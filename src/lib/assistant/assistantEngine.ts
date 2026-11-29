import type { AssistantAnswer, AssistantContext, ChatMessage } from './types';
import { STARTER_QUESTIONS } from './types';
import { findExact, matchKnowledge, normalize } from './knowledgeMatcher';
import {
  consumptionTrend, explainIncrease, facilityCompare, mentionedFacility, reactiveShare, taskPriorities,
} from './liveResolvers';
import type { NavTab } from '../../types/voltshield';

const SCREEN_LABELS: Record<string, { tab: NavTab; label: string }> = {
  genel: { tab: 'genel', label: 'Genel Bakış' },
  bugun: { tab: 'bugun', label: 'Enerji Panosu' },
  analiz: { tab: 'analiz', label: 'Analiz & Trendler' },
  kayip: { tab: 'kayip', label: 'Kayıp Kaynakları' },
  gorevler: { tab: 'gorevler', label: 'Görevler' },
  raporlar: { tab: 'raporlar', label: 'Raporlar' },
  ayarlar: { tab: 'ayarlar', label: 'Ayarlar' },
};

function kbAnswer(entry: { answer: string; targetScreen: string }): AssistantAnswer {
  const target = SCREEN_LABELS[entry.targetScreen];
  return { kind: 'kb', text: entry.answer, evidence: [], target };
}

function fallback(): AssistantAnswer {
  return {
    kind: 'fallback',
    text: 'Bu soruyu net eşleştiremedim. Fatura farkı, reaktif bedel payı, tüketim trendi, tesis kıyası veya görevler hakkında sorabilirsiniz; örnek: “' + STARTER_QUESTIONS[0] + '”',
    evidence: [],
  };
}

function smallTalk(nq: string, ctx: AssistantContext): AssistantAnswer | null {
  const facility = ctx.facilities.find(f => f.id === ctx.facilityId)?.name ?? 'seçili tesis';
  const period = ctx.selectedInvoice?.period;
  const scope = period ? `${facility} (${period})` : facility;

  if (/^(merhaba|selam|slm|gunaydin|iyi gunler|iyi aksamlar|hey|hi|hello)\b/.test(nq) || /\b(nasilsin|naber|ne haber)\b/.test(nq)) {
    return {
      kind: 'kb',
      text: `Merhaba! Ben VoltShield Asistanı. Şu an ${scope} verileri üzerinden inceleme yapmaya hazırım. Fatura artışlarını, reaktif bedel payını, tüketim trendini, tesis karşılaştırmalarını veya öncelikli görevleri sorabilirsiniz.`,
      evidence: [],
    };
  }

  if (/\b(sen nesin|nesin|kimsin|ne yaparsin|neler yaparsin|ne ise yararsin|amacin ne|gorevin ne|nasil yardimci|yardim|ozelliklerin)\b/.test(nq)) {
    return {
      kind: 'kb',
      text: `Ben VoltShield Asistanı'yım; amacım tesislerinizin elektrik faturalarındaki maliyet artışlarını ve reaktif enerji kayıplarını anlaşılır hale getirmek. Seçili tesis ve döneme göre canlı fatura farklarını hesaplar, reaktif bedel oranını çıkarır, 6 aylık tüketim trendini özetler, tesisleri kıyaslar ve öncelikli bakım/kontrol görevlerini listelerim. Ayrıca 500 soruluk enerji bilgi bankasından genel sorularınızı da yanıtlarım.`,
      evidence: [
        { label: 'Aktif kapsam', value: scope },
        { label: 'Bilgi bankası', value: '500 soru-cevap' },
      ],
      target: SCREEN_LABELS.genel,
    };
  }

  if (/^(tesekkur|tesekkurler|sag ol|sagol|eyvallah|gorusuruz|hosca kal|bye|tamam|harika|super)\b/.test(nq)) {
    return {
      kind: 'kb',
      text: 'Rica ederim! Fatura, reaktif bedel veya tesis karşılaştırmasıyla ilgili başka bir sorunuz olursa buradayım.',
      evidence: [],
    };
  }

  return null;
}

/** Önce canlı hesaplar (seçili tesis/dönem), sonra sohbet ve 500 soruluk bilgi bankası. */
export function askVoltShieldAssistant(query: string, ctx: AssistantContext): AssistantAnswer {
  const nq = normalize(query);
  if (!nq) return fallback();
  const asksDefinition = /\b(nedir|ne demek|neden olur)\b/.test(nq);
  const has = (...words: string[]) => words.some(w => nq.includes(w));
  const facilityMention = mentionedFacility(ctx, nq);

  if (!asksDefinition) {
    if ((has('hangi tesis') && !has('reaktif', 'tuketim', 'kwh')) || (has('tesis') && has('pahali', 'karsilastir') && has('maliyet', 'fatura', 'tutar'))) {
      return facilityCompare(ctx, nq);
    }
    if (has('fatura') && has('neden', 'niye') && has('artti', 'azaldi', 'degisti', 'yukseldi', 'dustu')) {
      return explainIncrease(ctx, nq);
    }
    if (has('reaktif') && has('yuzde', 'payi', 'pay ', 'orani', 'kac', 'ne kadar') && !has('en yuksek', 'toplam', 'ortalama')) {
      return reactiveShare(ctx, nq);
    }
    if (has('tuketim') && has('son alti', 'son 6', 'trend', 'nasil degisti', 'degisti') && !has('en yuksek', 'en dusuk')) {
      return consumptionTrend(ctx, nq);
    }
    if (has('gorev') && has('once', 'oncelik', 'hangi') && (!facilityMention || facilityMention === ctx.facilityId)) {
      return taskPriorities(ctx);
    }
  }

  if (!has('fatura', 'reaktif', 'tuketim', 'kwh', 'rapor', 'kompanzasyon', 'sayac')) {
    const chat = smallTalk(nq, ctx);
    if (chat) return chat;
  }

  const exact = findExact(query);
  if (exact) return kbAnswer(exact);
  const match = matchKnowledge(query);
  if (match) return kbAnswer(match.entry);
  return fallback();
}

const STORAGE_KEY = 'voltshield_assistant_chat_v1';

export function loadChat(): ChatMessage[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.slice(-60) : [];
  } catch {
    return [];
  }
}

export function saveChat(messages: ChatMessage[]) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-60))); } catch { /* storage unavailable */ }
}
