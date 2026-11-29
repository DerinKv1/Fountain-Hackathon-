# -*- coding: utf-8 -*-
"""VoltShield 500 soruluk soru-cevap seti uretici.
Veri src/utils/sampleData.ts ile birebir aynidir. Cikti: docs/*.xlsx ve src/data/assistantKnowledgeBase.json
"""
import json, os, zipfile
from xml.sax.saxutils import escape

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PERIODS = ['Mayıs 2026', 'Haziran 2026', 'Temmuz 2026', 'Ağustos 2026', 'Eylül 2026', 'Ekim 2026']
SITES = [
    ('Bursa · Dokuma Atölyesi', 'Bursa', [(30, 18200, 74800, 4200), (30, 19000, 79400, 7800), (31, 22400, 95600, 14300), (31, 23250, 104500, 29800), (30, 21900, 95300, 22500), (31, 21100, 90100, 19600)]),
    ('İzmir · Soğuk Zincir Deposu', 'İzmir', [(31, 8500, 31800, 0), (30, 9200, 34600, 2800), (31, 10000, 37100, 5500), (30, 10500, 38800, 4200), (30, 10500, 49000, 10500), (31, 9800, 42250, 6200)]),
    ('Ankara · Operasyon Kampüsü', 'Ankara', [(31, 7750, 30100, 2200), (30, 7500, 29500, 0), (30, 7800, 30900, 4100), (39, 10140, 40170, 9100), (24, 6240, 24960, 3600), (31, 7750, 30850, 5700)]),
]
TASKS = [
    ('G-01', 0, 3, 'Kompanzasyon panosunu incele', 'Reaktif Bedel Ajanı', 'todo'),
    ('G-02', 0, 4, 'Reaktif bedel düşüşünü kontrol et', 'Enerji yöneticisi', 'doing'),
    ('G-03', 0, 5, 'Reaktif bedelin 19.600 TL’ye düştüğünü doğrula', 'Enerji yöneticisi', 'done'),
    ('G-04', 1, 4, 'Birim maliyet artışının kalemlerini kontrol et', 'Fatura Maliyet Ajanı', 'todo'),
    ('G-05', 1, 3, 'Yaz tüketim artışında soğutma çalışma süresini kontrol et', 'Tesis operasyonu', 'done'),
    ('G-06', 1, 5, 'Ekim birim maliyetini Eylül ile kıyasla', 'Enerji analisti', 'doing'),
    ('G-07', 2, 3, '39 günlük okuma tarih aralığını kontrol et', 'Sayaç ve Tüketim Ajanı', 'done'),
    ('G-08', 2, 4, '24 günlük okuma süresini teyit et', 'Sayaç operasyonu', 'doing'),
    ('G-09', 2, 5, 'Sonraki okuma takvimini eşleştir', 'Tesis operasyonu', 'todo'),
]
REPORTS = [
    ('R-01', 0, 3, 'Kayıp Kaynakları', 'Ağustos reaktif bedel incelemesi', '2026-09-03'),
    ('R-02', 0, 5, 'Yönetici Özeti', 'Reaktif bedel düşüşü', '2026-11-03'),
    ('R-03', 1, 4, 'Teknik Kontrol', 'Eylül birim maliyet kontrolü', '2026-10-04'),
    ('R-04', 1, 5, 'Yönetici Özeti', 'Ekim fatura özeti', '2026-11-04'),
    ('R-05', 2, 3, 'Teknik Kontrol', 'Uzayan okuma dönemi', '2026-09-04'),
    ('R-06', 2, 4, 'Kayıp Kaynakları', 'Kısa okuma dönemi kontrolü', '2026-10-05'),
]
STATUS_TR = {'todo': 'açık', 'doing': 'işlemde', 'done': 'tamamlandı'}


def n0(v):
    return f"{round(v):,}".replace(',', '.')


def n1(v):
    return f"{v:,.1f}".replace(',', 'X').replace('.', ',').replace('X', '.')


def n2(v):
    return f"{v:,.2f}".replace(',', 'X').replace('.', ',').replace('X', '.')


def sg(v):
    return ('+' if v > 0 else '−' if v < 0 else '') + n0(abs(v))


def sgp(v):
    return ('+' if v > 0 else '−' if v < 0 else '') + '%' + n1(abs(v))


def B(s, m):
    d, k, a, r = SITES[s][2][m]
    return dict(days=d, kwh=k, amt=a, rea=r, oth=a - r, daily=round(k / d), unit=round(a / k, 2), share=r / a * 100)


def mo(m):
    return PERIODS[m].split()[0]


qa = []  # (soru, cevap, ekran, kategori)


def add(q, a, screen, cat):
    qa.append((q, a, screen, cat))


# ---------- A. Aylik fark (78) ----------
for s in range(3):
    sn, sh = SITES[s][0], SITES[s][1]
    for m in range(6):
        b = B(s, m)
        add(f"{sh} {PERIODS[m]} toplam fatura tutarı ne kadar?",
            f"{sn} tesisinin {PERIODS[m]} faturası {n0(b['amt'])} TL; bunun {n0(b['rea'])} TL'si reaktif bedel, {n0(b['oth'])} TL'si diğer kalemlerdir.", 'bugun', 'Fatura farkı')
        if m == 0:
            continue
        p = B(s, m - 1)
        d, dr, do = b['amt'] - p['amt'], b['rea'] - p['rea'], b['oth'] - p['oth']
        yon = 'arttı' if d > 0 else 'azaldı' if d < 0 else 'değişmedi'
        add(f"{sh} {PERIODS[m]} faturası {mo(m-1)} ayına göre neden {yon}?",
            f"Net fark {sg(d)} TL: reaktif bedel {sg(dr)} TL, diğer tutar {sg(do)} TL değişti. {mo(m-1)} {n0(p['amt'])} TL → {mo(m)} {n0(b['amt'])} TL.", 'genel', 'Fatura farkı')
        add(f"{sh} {PERIODS[m]} net fatura farkı kaç TL?",
            f"{mo(m-1)} ayına göre net fatura farkı {sg(d)} TL ({sgp(d / p['amt'] * 100)}).", 'bugun', 'Fatura farkı')
        add(f"{sh} {PERIODS[m]} reaktif bedel farkı {mo(m-1)} ayına göre ne kadar?",
            f"Reaktif bedel {n0(p['rea'])} TL'den {n0(b['rea'])} TL'ye geldi; fark {sg(dr)} TL.", 'kayip', 'Fatura farkı')
        add(f"{sh} {PERIODS[m]} diğer tutar farkı {mo(m-1)} ayına göre kaç TL?",
            f"Reaktif dışındaki tutar {n0(p['oth'])} TL'den {n0(b['oth'])} TL'ye geldi; fark {sg(do)} TL.", 'bugun', 'Fatura farkı')

# ---------- B. Reaktif bedel (75) ----------
for s in range(3):
    sh = SITES[s][1]
    for m in range(6):
        b = B(s, m)
        add(f"{sh} {PERIODS[m]} reaktif bedeli kaç TL?",
            f"{sh} {PERIODS[m]} faturasında reaktif bedel {n0(b['rea'])} TL." + (' Bu ay reaktif bedel görünmüyor.' if b['rea'] == 0 else ''), 'kayip', 'Reaktif bedel')
        add(f"{sh} {PERIODS[m]} reaktif bedel faturanın yüzde kaçı?",
            f"{n0(b['rea'])} TL reaktif bedel, {n0(b['amt'])} TL toplam faturanın %{n1(b['share'])}'ine denk geliyor.", 'kayip', 'Reaktif bedel')
        durum = 'yüksek (%20 üzeri)' if b['share'] >= 20 else 'orta (%10–20)' if b['share'] >= 10 else 'düşük (%10 altı)'
        add(f"{sh} {PERIODS[m]} reaktif bedel payı yüksek mi?",
            f"Pay %{n1(b['share'])}; bu seviye {durum} kabul edilir (yaklaşık sınıflama, resmî eşik değildir).", 'kayip', 'Reaktif bedel')
    tot = sum(B(s, m)['rea'] for m in range(6))
    best = max(range(6), key=lambda m: B(s, m)['rea'])
    shares = [B(s, m)['share'] for m in range(6)]
    add(f"{sh} tesisinde reaktif bedeli en yüksek ay hangisi?", f"{PERIODS[best]}: {n0(B(s, best)['rea'])} TL (fatura payı %{n1(B(s, best)['share'])}).", 'kayip', 'Reaktif bedel')
    add(f"{sh} tesisinde Mayıs–Ekim 2026 toplam reaktif bedel kaç TL?", f"Altı aylık toplam reaktif bedel {n0(tot)} TL.", 'kayip', 'Reaktif bedel')
    add(f"{sh} tesisinde ortalama reaktif bedel payı yüzde kaç?", f"Altı aylık aylık payların ortalaması %{n1(sum(shares) / 6)}.", 'kayip', 'Reaktif bedel')
for m in range(6):
    tr = sum(B(s, m)['rea'] for s in range(3))
    ta = sum(B(s, m)['amt'] for s in range(3))
    add(f"{PERIODS[m]} tüm tesislerde toplam reaktif bedel kaç TL?", f"Üç tesisin {PERIODS[m]} reaktif bedeli toplam {n0(tr)} TL.", 'kayip', 'Reaktif bedel')
    add(f"{PERIODS[m]} şirket genelinde reaktif bedel payı yüzde kaç?", f"Toplam {n0(tr)} TL reaktif bedel, {n0(ta)} TL şirket faturasının %{n1(tr / ta * 100)}'i.", 'kayip', 'Reaktif bedel')

# ---------- C. Tuketim (78) ----------
for s in range(3):
    sh = SITES[s][1]
    for m in range(6):
        b = B(s, m)
        add(f"{sh} {PERIODS[m]} toplam tüketim kaç kWh?", f"{PERIODS[m]} döneminde {n0(b['kwh'])} kWh tüketim, {b['days']} günlük okuma.", 'analiz', 'Tüketim')
        add(f"{sh} {PERIODS[m]} günlük ortalama tüketim kaç kWh?", f"{n0(b['kwh'])} kWh / {b['days']} gün = günlük yaklaşık {n0(b['daily'])} kWh.", 'analiz', 'Tüketim')
        add(f"{sh} {PERIODS[m]} birim maliyet kaç TL/kWh?", f"Toplam fatura / toplam kWh = {n2(b['unit'])} TL/kWh (resmî tarife fiyatı değildir).", 'analiz', 'Tüketim')
        if m:
            p = B(s, m - 1)
            dk = b['kwh'] - p['kwh']
            add(f"{sh} {PERIODS[m]} tüketimi {mo(m-1)} ayına göre nasıl değişti?",
                f"{n0(p['kwh'])} kWh → {n0(b['kwh'])} kWh ({sg(dk)} kWh, {sgp(dk / p['kwh'] * 100)}). Günlük tüketim {n0(p['daily'])} → {n0(b['daily'])} kWh.", 'analiz', 'Tüketim')
    ks = [B(s, m)['kwh'] for m in range(6)]
    hi, lo = ks.index(max(ks)), ks.index(min(ks))
    add(f"{sh} tesisinde tüketimi en yüksek ay hangisi?", f"{PERIODS[hi]}: {n0(max(ks))} kWh.", 'analiz', 'Tüketim')
    add(f"{sh} tesisinde tüketimi en düşük ay hangisi?", f"{PERIODS[lo]}: {n0(min(ks))} kWh.", 'analiz', 'Tüketim')
    add(f"{sh} tesisinde son altı ayda tüketim nasıl değişti?",
        f"Mayıs {n0(ks[0])} kWh → Ekim {n0(ks[5])} kWh ({sgp((ks[5] - ks[0]) / ks[0] * 100)}); zirve {PERIODS[hi]} ({n0(max(ks))} kWh).", 'analiz', 'Tüketim')

# ---------- D. Tesis karsilastirma (54) ----------
for m in range(6):
    r = lambda key: sorted(range(3), key=lambda s: -B(s, m)[key])
    f = r('amt')
    add(f"{PERIODS[m]} hangi tesisin fatura tutarı en yüksek?", f"{SITES[f[0]][1]} {n0(B(f[0], m)['amt'])} TL ile en yüksek; ardından {SITES[f[1]][1]} ({n0(B(f[1], m)['amt'])} TL) ve {SITES[f[2]][1]} ({n0(B(f[2], m)['amt'])} TL).", 'bugun', 'Tesis karşılaştırma')
    u = r('unit')
    add(f"{PERIODS[m]} hangi tesisin birim maliyeti (TL/kWh) en yüksek?", f"{SITES[u[0]][1]} {n2(B(u[0], m)['unit'])} TL/kWh ile en yüksek; en düşük {SITES[u[2]][1]} ({n2(B(u[2], m)['unit'])} TL/kWh).", 'bugun', 'Tesis karşılaştırma')
    re_ = r('rea')
    add(f"{PERIODS[m]} hangi tesisin reaktif bedeli en yüksek?", f"{SITES[re_[0]][1]} {n0(B(re_[0], m)['rea'])} TL ile en yüksek reaktif bedele sahip.", 'kayip', 'Tesis karşılaştırma')
    k = r('kwh')
    add(f"{PERIODS[m]} hangi tesis en çok elektrik tüketti?", f"{SITES[k[0]][1]} {n0(B(k[0], m)['kwh'])} kWh ile en yüksek tüketimde.", 'analiz', 'Tesis karşılaştırma')
    ta = sum(B(s, m)['amt'] for s in range(3))
    tk = sum(B(s, m)['kwh'] for s in range(3))
    add(f"{PERIODS[m]} şirketin toplam elektrik faturası ne kadar?", f"Üç tesis toplam {n0(ta)} TL.", 'bugun', 'Tesis karşılaştırma')
    add(f"{PERIODS[m]} şirketin toplam tüketimi kaç kWh?", f"Üç tesis toplam {n0(tk)} kWh tüketti.", 'analiz', 'Tesis karşılaştırma')
    for a, b2 in ((0, 1), (0, 2), (1, 2)):
        ba, bb = B(a, m), B(b2, m)
        hi, lo = (a, b2) if ba['amt'] >= bb['amt'] else (b2, a)
        add(f"{PERIODS[m]} {SITES[a][1]} mı {SITES[b2][1]} mı daha pahalı?",
            f"{SITES[hi][1]} daha yüksek: {n0(B(hi, m)['amt'])} TL; {SITES[lo][1]} {n0(B(lo, m)['amt'])} TL (fark {n0(abs(ba['amt'] - bb['amt']))} TL).", 'bugun', 'Tesis karşılaştırma')

# ---------- E. Gorev ve rapor (45) ----------
for tid, s, m, title, owner, st in TASKS:
    sh = SITES[s][1]
    add(f"{tid} görevi nedir ve kime atanmış?", f"{tid}: «{title}» ({sh}, {PERIODS[m]}). Sorumlu: {owner}. Durum: {STATUS_TR[st]}.", 'gorevler', 'Görev ve rapor')
    add(f"{tid} görevinin durumu nedir?", f"{tid} şu an {STATUS_TR[st]} durumunda ({owner}).", 'gorevler', 'Görev ve rapor')
for s in range(3):
    sh = SITES[s][1]
    ts = [t for t in TASKS if t[1] == s]
    opn = [t for t in ts if t[5] != 'done']
    add(f"{sh} tesisinde kaç görev var?", f"{len(ts)} görev: " + ', '.join(f"{n} {STATUS_TR[x]}" for x in ('todo', 'doing', 'done') for n in [sum(1 for t in ts if t[5] == x)]) + '.', 'gorevler', 'Görev ve rapor')
    add(f"{sh} tesisinde hangi görevleri önce ele almalıyım?", f"Açık/işlemde görevler: " + '; '.join(f"{t[0]} {t[3]} ({STATUS_TR[t[5]]})" for t in opn) + '. Önce açık olanlardan başlayın.', 'gorevler', 'Görev ve rapor')
    add(f"{sh} tesisinde tamamlanan görevler hangileri?", ', '.join(f"{t[0]} {t[3]}" for t in ts if t[5] == 'done') + ' tamamlandı.', 'gorevler', 'Görev ve rapor')
for st in ('todo', 'doing', 'done'):
    ts = [t for t in TASKS if t[5] == st]
    add(f"Demo verisinde {STATUS_TR[st]} durumunda kaç görev var?", f"{len(ts)} görev: " + ', '.join(t[0] for t in ts) + '.', 'gorevler', 'Görev ve rapor')
add("Toplam kaç görev var ve durumları nedir?", "Başlangıçta 9 görev var: 3 açık, 3 işlemde, 3 tamamlandı.", 'gorevler', 'Görev ve rapor')
add("Hangi görevleri önce ele almalıyım?", "Önce açık görevler: G-01 Kompanzasyon panosunu incele (Bursa, reaktif bedel en yüksek), G-04 birim maliyet artışı (İzmir), G-09 okuma takvimi (Ankara).", 'gorevler', 'Görev ve rapor')
for rid, s, m, tpl, title, dt in REPORTS:
    sh = SITES[s][1]
    add(f"{rid} raporu ne anlatıyor?", f"{rid} «{title}» ({tpl}), {sh} {PERIODS[m]}; oluşturulma {dt}.", 'raporlar', 'Görev ve rapor')
    add(f"{sh} {PERIODS[m]} için hangi rapor hazırlanmış?", f"{tpl} şablonuyla «{title}» raporu ({rid}) kayıtlı.", 'raporlar', 'Görev ve rapor')
add("Hangi rapor şablonları var?", "Üç şablon: Yönetici Özeti, Teknik Kontrol ve Kayıp Kaynakları. Her biri özet veya detaylı hazırlanabilir.", 'raporlar', 'Görev ve rapor')
add("Başlangıçta kaç örnek rapor var?", "6 örnek rapor var (R-01…R-06).", 'raporlar', 'Görev ve rapor')
for s in range(3):
    sh = SITES[s][1]
    rs = [r for r in REPORTS if r[1] == s]
    add(f"{sh} tesisinde hangi örnek raporlar var?", ', '.join(f"{r[0]} {r[4]}" for r in rs) + '.', 'raporlar', 'Görev ve rapor')
add("Sabah Enerji Kontrolü nedir?", "Yönetici Ajanı'nın dört uzman ajanın (Reaktif Bedel, Fatura Maliyet, Sayaç ve Tüketim, Fatura Veri Kalitesi) sonucunu toplayıp öncelikli aksiyonu önerdiği oturum. 09.00 TSİ oturumu uygulamada elle başlatılır.", 'bugun', 'Görev ve rapor')
add("Hangi uzman ajanlar var?", "Reaktif Bedel, Fatura Maliyet, Sayaç ve Tüketim, Fatura Veri Kalitesi. Yerel kurallarla çalışırlar.", 'gorevler', 'Görev ve rapor')
add("Bursa Ağustos 2026 için ne yapılmalı?", "29.800 TL reaktif bedel (%28,5 pay) var; G-01 ile kompanzasyon panosu incelenmeli, R-01 raporuna bakılmalı.", 'kayip', 'Görev ve rapor')
add("Ankara okuma dönemleri için hangi görevler var?", "G-07 (39 günlük okuma, tamamlandı), G-08 (24 günlük okuma, işlemde), G-09 (okuma takvimi, açık).", 'gorevler', 'Görev ve rapor')
add("İzmir Eylül birim maliyeti için görev var mı?", "G-04 birim maliyet artışı (açık) ve G-06 Ekim birim maliyetinin Eylül ile kıyası (işlemde) var.", 'gorevler', 'Görev ve rapor')

# ---------- F. Veri kalitesi (35) ----------
for s in range(3):
    sh = SITES[s][1]
    for m in range(6):
        b = B(s, m)
        fark = 'standart' if 28 <= b['days'] <= 31 else 'standart dışı'
        add(f"{sh} {PERIODS[m]} okuma süresi kaç gün?", f"{b['days']} gün ({fark} okuma dönemi). Günlük tüketim {n0(b['daily'])} kWh.", 'analiz', 'Veri kalitesi')
dq = [
    ("Ankara Ağustos 2026 neden 39 günlük okuma var?", "Uzayan okuma toplam tüketimi 10.140 kWh'e çıkarmıştır; günlük tüketim yaklaşık 260 kWh'dir. G-07 görevi bunu inceler."),
    ("Ankara Eylül 2026 neden 24 günlük okuma var?", "Kısa okuma toplam tüketimi 6.240 kWh'e düşürür; günlük 260 kWh sabit kalır. G-08 görevi teyit eder."),
    ("Uzun okuma dönemi faturayı nasıl etkiler?", "Gün sayısı arttıkça toplam kWh ve tutar artar; karşılaştırma için günlük ortalama kWh esas alınmalıdır."),
    ("Kısa okuma dönemi faturayı nasıl etkiler?", "Toplam kWh ve tutar düşer; bu gerçek tasarruf olmayabilir, günlük tüketime bakın."),
    ("Eksik ay nasıl tespit edilir?", "Dönemler arasında takvim ayı boşluğu varsa uygulama eksik ayı işaretler (ör. Haziran yoksa Mayıs–Temmuz arası boşluk)."),
    ("Yinelenen dönem nedir?", "Aynı tesis için aynı ay iki kez girilmişse yinelenen dönemdir; yeni kayıt eskisini günceller."),
    ("Geçersiz CSV satırı nedir?", "Dönem okunamayan, sayısı geçersiz veya reaktif bedeli toplam tutardan büyük satırlardır; içe aktarmada işaretlenir."),
    ("CSV dosyasının başlığı nasıl olmalı?", "Dönem;Okuma Süresi (gün);Toplam Tüketim (kWh);Toplam Fatura (TL);Reaktif Bedel (TL) — noktalı virgülle ayrılır."),
    ("CSV'de dönem hangi biçimde girilir?", "2026-05 gibi yıl-ay veya Mayıs 2026 gibi ay adı biçimi kullanılabilir."),
    ("Reaktif bedel toplam faturadan büyük olabilir mi?", "Hayır; örnek CSV'deki 31.000 TL reaktif / 29.000 TL toplam satırı geçersiz sayılır."),
    ("Belirsiz dönem içeren CSV satırı ne olur?", "«Belirsiz» gibi çözümlenemeyen dönemli satır geçersiz olarak işaretlenir ve alınmaz."),
    ("Aynı ayın iki farklı yazımı yinelenen sayılır mı?", "Evet, 2026-07 ve Temmuz 2026 aynı dönemdir ve yinelenen olarak işaretlenir."),
    ("Fatura verisi eksikse asistan ne yapar?", "Rakam uydurmaz; hangi tesis ve ayın faturasına ihtiyaç olduğunu söyler ve fatura ekleme ekranına yönlendirir."),
    ("Önceki ay faturası yoksa fark hesaplanır mı?", "Hayır; aylık fark için bir önceki takvim ayının faturası gerekir."),
    ("Veri kalitesi ajanı ne kontrol eder?", "Eksik aylar, yinelenen dönemler, geçersiz satırlar ve olağan dışı okuma sürelerini kontrol eder."),
    ("Demo veri kaç fatura içerir?", "18 sentetik fatura: 3 tesis × Mayıs–Ekim 2026."),
    ("Demo veriyi nasıl gizlerim?", "Ayarlar'dan örnek verileri kapatabilirsiniz; kendi faturalarınız korunur."),
]
for q, a in dq:
    add(q, a, 'gorevler' if 'ajan' in q else 'analiz', 'Veri kalitesi')

# ---------- G. Genel bilgi ve kullanim (150) ----------
G = []
def g(q, a, screen='genel'):
    G.append((q, a, screen))

# reaktif enerji kavramlari (70)
reak = [
    ("Reaktif enerji nedir?", "Motor, trafo gibi manyetik alan kuran yüklerin şebekeden çektiği ve işe dönüşmeyen enerji bileşenidir; aktif enerjiyle birlikte akım çeker."),
    ("Aktif enerji nedir?", "Isı, hareket, ışık gibi işe dönüşen ve kWh olarak ölçülen enerjidir."),
    ("Reaktif bedel nedir?", "Reaktif enerji tüketimi belirlenen sınırları aştığında faturaya yansıyan ek bedeldir."),
    ("Endüktif reaktif enerji nedir?", "Motor, trafo ve balast gibi bobinli yüklerin çektiği reaktif enerjidir."),
    ("Kapasitif reaktif enerji nedir?", "Kondansatör ve aşırı kompanzasyonun şebekeye verdiği reaktif enerjidir."),
    ("Güç faktörü (cos φ) nedir?", "Aktif gücün görünür güce oranıdır; 1'e yaklaştıkça reaktif çekiş azalır."),
    ("İyi bir güç faktörü kaç olmalı?", "Genelde 0,95 ve üzeri hedeflenir; düşük değerler reaktif bedel riskini artırır."),
    ("Kompanzasyon nedir?", "Kondansatör grupları ile reaktif enerjiyi yerinde karşılayıp şebekeden çekilen reaktifi azaltma işlemidir."),
    ("Kompanzasyon panosu ne işe yarar?", "Reaktif yüke göre kondansatör gruplarını devreye alıp çıkararak güç faktörünü hedefte tutar."),
    ("Reaktif röle nedir?", "Güç faktörünü ölçüp kondansatör kademelerini otomatik devreye alan kontrol cihazıdır."),
    ("Kondansatör grubu arızalanırsa ne olur?", "Reaktif enerji çekişi artar, güç faktörü düşer ve reaktif bedel yükselebilir."),
    ("Reaktif bedel neden aniden artar?", "Kondansatör arızası, röle ayarı, yük artışı veya aşırı kompanzasyon gibi nedenlerle artabilir; kesin neden saha ölçümüyle bulunur."),
    ("Aşırı kompanzasyon nedir?", "Gereğinden fazla kondansatör devrede kalması; kapasitif reaktif çekişe ve bedele yol açabilir."),
    ("Reaktif bedel nasıl düşürülür?", "Kompanzasyon panosu bakımı, kondansatör yenileme ve röle ayarı ile düşürülür; önce sayaç kayıtları incelenmelidir."),
    ("Reaktif bedeli engellemek için hangi bakım yapılır?", "Periyodik pano bakımı, kondansatör kapasite ölçümü, kontaktör ve sigorta kontrolü."),
    ("Reaktif bedel hangi tesislerde görülür?", "Motor, kompresör, soğutma ve dokuma gibi endüktif yükü yüksek tesislerde sık görülür."),
    ("Reaktif oran nedir?", "Reaktif enerjinin aktif enerjiye oranıdır; sınırı aşan kısım bedellendirilir."),
    ("Endüktif oran sınırı nedir?", "Mevzuatta aktif enerjinin belirli bir yüzdesi (genelde %20) endüktif sınır olarak uygulanır; güncel sınırı dağıtım şirketinizden teyit edin."),
    ("Kapasitif oran sınırı nedir?", "Aktif enerjinin belirli bir yüzdesi (genelde %15) kapasitif sınırdır; güncel değeri dağıtım şirketinden teyit edin."),
    ("Reaktif enerji sayacı nasıl okunur?", "Sayaçtaki endüktif ve kapasitif reaktif endeksler ayrı okunur; dönem farkı tüketimi verir."),
    ("Reaktif bedel fatura kalemlerinde nerede görünür?", "Genellikle reaktif enerji bedeli satırı olarak ayrı yazılır; VoltShield bunu tek tutar olarak alır."),
    ("Reaktif bedel KDV'li mi girilir?", "Faturadaki reaktif bedel satırını, toplam fatura ile aynı kapsamda (KDV dahil/hariç) girmeniz tutarlılık için önemlidir."),
    ("Reaktif bedel payı nasıl hesaplanır?", "Reaktif bedel / toplam fatura tutarı × 100."),
    ("Reaktif bedel payı yüzde kaç olursa dikkat etmeliyim?", "VoltShield'de %20 üzeri yüksek, %10–20 orta kabul edilir; resmî eşik değildir, izleme amaçlıdır."),
    ("Reaktif bedel her ay görünür mü?", "Hayır; sınırlar aşılmazsa 0 TL olabilir (ör. İzmir Mayıs 2026)."),
    ("Reaktif bedel tasarruf potansiyeli midir?", "Evet, düzeltilebilir bir kayıp kalemidir; ancak tasarruf garantisi verilemez."),
    ("Kompanzasyon yatırımı kaç ayda kendini öder?", "Reaktif bedel tutarına ve pano maliyetine bağlıdır; yüksek reaktif bedelli tesislerde genelde kısa sürede geri dönüş beklenir, teklifle teyit edin."),
    ("Trafo boşta çalışırsa reaktif bedel oluşur mu?", "Evet, boşta çalışan trafo reaktif çeker; yük az olsa da reaktif sınırı aşılabilir."),
    ("Frekans konvertörü reaktif etkiler mi?", "Konvertörler genelde güç faktörünü iyileştirir ancak harmonik üretebilir; kondansatör seçimi harmonik filtreli olmalıdır."),
    ("Harmonik nedir?", "Şebeke frekansının katlarında oluşan bozulmadır; kondansatörlere zarar verip kompanzasyonu etkileyebilir."),
    ("Detüneli kondansatör nedir?", "Harmoniklerin yüksek olduğu tesislerde rezonansı önleyen reaktörlü kondansatör grubudur."),
    ("Kompanzasyon panosu ne sıklıkla bakıma alınmalı?", "En az yılda bir; sıcak ve tozlu ortamlarda daha sık kontrol önerilir."),
    ("Kondansatör ömrü ne kadardır?", "Ortam ve yüke bağlı olarak yaklaşık 5–10 yıl; kapasite kaybı ölçümle izlenmelidir."),
    ("Sabit kompanzasyon nedir?", "Tek bir kondansatör grubunun sürekli devrede olduğu yöntemdir; yük değişkense yetersiz kalır."),
    ("Otomatik kompanzasyon nedir?", "Reaktif röle ile kademelerin yüke göre otomatik devreye girdiği sistemdir."),
    ("Dinamik kompanzasyon nedir?", "Hızlı değişen yüklerde tristör anahtarlamalı, çok hızlı tepki veren kompanzasyon türüdür."),
    ("Reaktif bedel itirazı yapılabilir mi?", "Sayaç ve hesaplama hatasından şüpheleniyorsanız dağıtım şirketine kayıtlarla itiraz edilebilir; önce kendi sayaç kayıtlarınızı doğrulayın."),
    ("Reaktif bedel tarife değişimiyle ilgili mi?", "Bedel birim fiyatları tarifeyle değişir; ancak miktar kompanzasyon kalitesine bağlıdır."),
    ("Güç faktörünü nasıl ölçerim?", "Şebeke analizörü veya sayacın reaktif/aktif endeks oranından hesaplanır."),
    ("Reaktif bedel sorumlusu kim olmalı?", "Elektrik bakım ekibi ve enerji yöneticisi; VoltShield'de görev olarak atanabilir."),
    ("Reaktif bedel için görev nasıl açılır?", "Kayıp Kaynakları'nda bulgudan «Görev oluştur» ile veya Görevler ekranından manuel açılır."),
    ("Reaktif bedel için rapor nasıl hazırlanır?", "Kayıp Kaynakları'ndan veya Raporlar'dan Kayıp Kaynakları ya da Teknik Kontrol şablonu seçilir."),
    ("Reaktif bedel azaldı, nasıl doğrularım?", "Sonraki 2–3 fatura dönemini aynı günlük tüketimle karşılaştırın; Analiz & Trendler'de reaktif bedel tüm aylar görünür."),
    ("Reaktif bedel tek başına faturayı yükseltir mi?", "Evet; Bursa Ağustos 2026'da reaktif bedel faturanın %28,5'ini oluşturmuştur."),
    ("Güneş enerjisi santrali reaktif bedeli etkiler mi?", "GES aktif enerji üretir; reaktif ihtiyaç şebekeden sürerse bedel devam eder. İnvertör ayarları ayrıca incelenmelidir."),
    ("Jeneratör reaktif bedeli etkiler mi?", "Jeneratör devredeyken şebeke reaktifi çekilmez; geçişte kompanzasyon uyumu kontrol edilmelidir."),
    ("Kompanzasyon kademe sayısı yeterli mi nasıl anlaşılır?", "Yük değişirken güç faktörü hedefin altına düşüyorsa kademe sayısı veya güçleri yetersiz olabilir."),
    ("Reaktif röle ayarı neden önemlidir?", "Hedef cos φ ve gecikme ayarları yanlışsa kondansatörler geç devreye girer veya salınım yapar."),
    ("Kontaktör arızası reaktif bedeli artırır mı?", "Evet; yapışan veya çekmeyen kontaktör kondansatör grubunu devre dışı bırakabilir."),
    ("Kondansatör sigortası atarsa ne olur?", "İlgili grup devre dışı kalır, reaktif çekiş artar; pano bakımında sigortalar kontrol edilmelidir."),
    ("Reaktif bedel hangi saatte oluşur?", "Genellikle aylık toplam endekslerden hesaplanır; saatlik izleme için şebeke analizörü gerekir."),
    ("Reaktif bedel yaz aylarında neden artar?", "Soğutma ve klima yükleri artınca endüktif yük büyür; kompanzasyon yetersizse bedel yükselir."),
    ("Reaktif bedel düşük tesiste izleme gerekir mi?", "Evet, rutin pano gözlemi ve aylık fatura takibi sürdürülmelidir."),
    ("Reaktif enerji kayıp mıdır?", "Doğrudan iş yapmaz ve hatlarda ek akım/kayıp yaratır; bu yüzden azaltılması hedeflenir."),
    ("Reaktif akım kablo ısınmasına yol açar mı?", "Evet, ek akım hat kayıplarını ve ısınmayı artırır."),
    ("Trafo kapasitesi reaktiften etkilenir mi?", "Reaktif akım trafoyu yükler; iyi kompanzasyon trafo kapasitesini serbest bırakır."),
    ("Dağıtım şirketi reaktif sınırı ne zaman uygular?", "Sayaç okuma dönemi sonunda endüktif/kapasitif oranlar kontrol edilip sınırı aşan kısım faturalanır."),
    ("Reaktif bedel hangi birimle ölçülür?", "kVArh (kilovolt-amper reaktif saat) ile ölçülür; faturada TL olarak görünür."),
    ("kVAr nedir?", "Reaktif gücün birimidir; kondansatör grubu gücü kVAr ile ifade edilir."),
    ("Kondansatör gücü nasıl seçilir?", "Aktif güç, mevcut ve hedef cos φ'den hesaplanır; harmonik durumu da dikkate alınmalıdır."),
    ("Reaktif bedelin tek nedeni kompanzasyon mudur?", "Hayır; sayaç, okuma, yük profili ve faturalama hataları da etkili olabilir."),
    ("Reaktif bedel için sayaç kayıtlarında ne aranır?", "Endüktif/kapasitif endeksler, dönem başlangıç-bitişi ve oran sınırı aşımı kontrol edilir."),
    ("Reaktif bedel olan ay ile olmayan ayı nasıl karşılaştırırım?", "Analiz & Trendler'de reaktif bedel metriğini seçip ardışık ay karşılaştırmasına bakın."),
    ("Kapasitif bedel neden çıkar?", "Düşük yükte kondansatörlerin fazla kalması veya hızlı çıkmaması nedeniyle oluşur."),
    ("Hafta sonu yük düşünce reaktif bedel artar mı?", "Kondansatörler devrede kalırsa kapasitif çekiş artabilir; röle kademe çıkışı kontrol edilmelidir."),
    ("Reaktif bedel için kısa vadeli ilk adım nedir?", "Fatura dönemindeki sayaç kayıtlarını ve kompanzasyon panosunun çalışma durumunu kontrol etmek."),
    ("Kompanzasyon panosunu kim bakıma alır?", "Yetkili elektrik bakım ekibi veya pano üreticisinin servisi."),
    ("Reaktif bedel verisini uygulamaya nasıl girerim?", "Fatura ekle formundaki «Reaktif Bedel (TL)» alanına faturadaki tutarı yazın veya CSV'de son sütun olarak girin."),
]
for q, a in reak:
    g(q, a, 'kayip')
# fatura kalemleri / tarife / maliyet (45)
fat = [
    ("Elektrik faturasında hangi kalemler bulunur?", "Aktif enerji bedeli, dağıtım bedeli, reaktif bedel (varsa), vergi/fonlar ve KDV gibi kalemler bulunur."),
    ("Toplam fatura tutarı neleri kapsar?", "Faturadaki ödenecek toplam tutar; VoltShield'de reaktif bedel bu tutarın içinde sayılır."),
    ("kWh nedir?", "Kilowatt-saat; elektrik enerjisi tüketim birimidir."),
    ("TL/kWh nasıl hesaplanır?", "Toplam fatura tutarı / toplam kWh. VoltShield'deki değer resmî tarife fiyatı değil, ortalama fatura maliyetidir."),
    ("Birim maliyet neden aylar arasında değişir?", "Reaktif bedel, tarife/vergi değişimi ve sabit kalemlerin tüketime oranı birim maliyeti oynatır."),
    ("Birim maliyet artışında önce neye bakmalıyım?", "Reaktif bedel etkisini ayırın, sonra fatura üzerindeki aktif enerji, dağıtım ve vergi kalemlerini karşılaştırın."),
    ("Günlük ortalama tüketim neden önemli?", "Okuma süreleri 24–39 gün arasında değişebildiği için dönemleri adil karşılaştırmanın yoludur."),
    ("Okuma süresi nedir?", "Sayacın iki okuma tarihi arasındaki gün sayısıdır; faturanın kapsadığı süreyi gösterir."),
    ("Faturam tüketim düşmesine rağmen neden arttı?", "Reaktif bedel artışı, tarife değişimi veya uzayan okuma dönemi sebep olabilir; Kayıp Kaynakları ekranı kırılımı gösterir."),
    ("Okuma süresini normalize etmek ne demek?", "Toplam kWh ve tutarı gün sayısına bölerek dönemleri günlük bazda kıyaslamak."),
    ("Aylık fatura farkı nasıl hesaplanır?", "Seçili ay faturası − önceki takvim ayı faturası; reaktif ve diğer tutar farklarına ayrılır."),
    ("Diğer tutar farkı ne demek?", "Net fark eksi reaktif bedel farkıdır; yani reaktif dışındaki kalemlerin değişimi."),
    ("Net fatura farkı nedir?", "Toplam fatura tutarının bir önceki aya göre değişimidir."),
    ("Ardışık ay karşılaştırması nedir?", "Her ayın hemen önceki takvim ayıyla kıyaslanmasıdır; Ayarlar'dan yıllık kıyas seçilebilir."),
    ("Yıllık karşılaştırma nedir?", "Bir ayın geçen yıl aynı ayla kıyaslanmasıdır (yoy); geçen yıl verisi gerekir."),
    ("Elektrik tarifesi nasıl seçilir?", "Tüketim profiline göre tek zamanlı veya çok zamanlı tarifeler değerlendirilir; resmî bilgi için dağıtım şirketine danışın."),
    ("Çok zamanlı tarife nedir?", "Gündüz, puant ve gece saatlerine farklı fiyat uygulanan tarifedir."),
    ("Puant saati nedir?", "Elektrik talebinin ve birim fiyatın en yüksek olduğu saat dilimidir."),
    ("Elektrik maliyetini düşürmenin yolları nelerdir?", "Reaktif bedeli sıfırlamak, yükü gece saatlerine kaydırmak, verimli motor ve aydınlatma, tarife optimizasyonu."),
    ("Yük kaydırma nedir?", "Esnek tüketimi pahalı saatlerden ucuz saatlere taşımaktır."),
    ("Verimli motor kullanmak maliyeti düşürür mü?", "Evet, IE3/IE4 motorlar aynı işi daha az kWh ile yapar."),
    ("LED aydınlatma ne kadar tasarruf sağlar?", "Geleneksel armatürlere göre genelde %50–70 daha az enerji harcar."),
    ("Sıcak ve soğuk zincir depolarda tüketim neden yüksektir?", "Kompresör ve soğutma sistemleri sürekli çalıştığı için baz yük yüksektir."),
    ("Tüketim trendi neden önemli?", "Mevsimsel değişim ve anormal sıçramaları erken yakalamayı sağlar."),
    ("Fatura tutarı tek başına yeterli bir gösterge mi?", "Hayır; kWh, gün sayısı ve reaktif bedel birlikte okunmalıdır."),
    ("Fatura bedeli neden her yıl artar?", "Birim fiyat, dağıtım ve vergi güncellemeleri etkili olur; VoltShield resmî tarife analizi yapmaz."),
    ("KDV faturada nasıl yer alır?", "Toplam tutara dahil veya ayrı satırdır; veri girişinde aynı kapsamı kullanın."),
    ("Elektrik tüketim vergisi nedir?", "Faturada ayrı satır olarak yer alan vergi/fon kalemleridir; tutar tarifeye göre değişir."),
    ("Sabit bağlantı gücü bedeli nedir?", "Sözleşme gücüne bağlı olarak tüketimden bağımsız alınan bedeldir."),
    ("Sözleşme gücü aşımı nedir?", "Çekilen gücün sözleşme gücünü aşması durumunda uygulanan ek bedel."),
    ("Demand (talep) bedeli nedir?", "Belirli tarifelerde en yüksek talep gücüne göre alınan bedeldir."),
    ("Faturayı doğrulamak için neye bakmalıyım?", "Endeksleri, okuma tarihlerini, birim fiyatları ve reaktif sınır aşımlarını kontrol edin."),
    ("Fatura hatası şüphesinde ne yapılır?", "Dağıtım/tedarik şirketine itiraz ve düzeltme talebi yapılır; sayaç kayıtları eklenmelidir."),
    ("Aylık maliyet bütçesi nasıl yapılır?", "Geçen aylar birim maliyeti ve günlük kWh ortalaması ile projeksiyon yapılabilir; VoltShield bu verileri gösterir."),
    ("Tesisler arası maliyet kıyası neden yapılır?", "Hangi tesisin birim maliyetinin ve reaktif payının yüksek olduğunu bulup aksiyonu önceliklendirmek için."),
    ("Birim maliyeti en düşük tesis en verimli midir?", "Zorunlu değil; sektör, yük ve tarife farkları vardır. Yorum yaparken bağlamı dikkate alın."),
    ("Toplam tüketim ile günlük tüketim arasındaki fark nedir?", "Toplam tüketim dönemin tamamı, günlük tüketim dönemin gün sayısına bölünmüş halidir."),
    ("Faturalar neden 30 günden farklı olur?", "Sayaç okuma tarihleri değiştiği için; bu durum toplam tutarı yanıltabilir."),
    ("Tüketimi yıl bazında nasıl izlerim?", "Her ay faturayı girerek Analiz & Trendler'de tüm ayları görebilirsiniz."),
    ("Enerji verimliliği için ilk adım nedir?", "Ölçmek: aylık kWh, günlük tüketim ve reaktif bedeli düzenli izlemek."),
    ("Peak tüketim ayını nasıl bulurum?", "Analiz & Trendler'de toplam tüketim metriğinde en yüksek aya bakın."),
    ("Sezonsallık nedir?", "Tüketimin mevsime göre tekrarlayan değişimidir; yaz soğutma yükü gibi."),
    ("Enerji kimlik belgesi nedir?", "Yapıların enerji performansını gösteren belgedir; VoltShield'in kapsamı dışındadır."),
    ("Sayaç okuma hatası nasıl anlaşılır?", "Günlük tüketimde açıklanamayan sıçrama veya düşüş ve olağan dışı okuma süresi uyarı işaretidir."),
    ("VoltShield resmî tarife analizi yapar mı?", "Hayır; fatura verilerinden hesaplanan göstergeler sunar, tasarruf garantisi vermez."),
]
for q, a in fat:
    g(q, a, 'analiz')
# VoltShield kullanim (35)
kul = [
    ("VoltShield nedir?", "Tesislerin elektrik faturalarını karşılaştıran, reaktif bedeli görünür kılan ve bulguları göreve/rapora dönüştüren bir uygulamadır."),
    ("Genel Bakış ekranında ne var?", "Tüketim trendi, reaktif bedel payı, aylık fatura farkı ve görev durumu dört grafikle özetlenir; son rapor altta görünür.", 'genel'),
    ("Detayları gör bağlantısı ne yapar?", "Kartın ilgili ekranına gider (ör. tüketim kartı Analiz & Trendler'e).", 'genel'),
    ("Enerji Panosu ne gösterir?", "Dört KPI, aylık fark, fatura geçmişi ve tesis karşılaştırmasını tek sayfada gösterir.", 'bugun'),
    ("Analiz & Trendler ekranı ne işe yarar?", "Fatura tutarı, tüketim, günlük tüketim ve reaktif bedeli tüm aylar ve ardışık ay karşılaştırmasıyla inceler.", 'analiz'),
    ("Kayıp Kaynakları ekranı ne yapar?", "Reaktif bedel grafiği, fatura dağılımı ve bulgu ayrıntılarını gösterir; bulgudan görev veya rapor açılır.", 'kayip'),
    ("Görevler ekranında neler yapılır?", "Görev oluşturma, kişiye veya ajana atama, devir, dört adımlı yol haritası, not ve işlem geçmişi.", 'gorevler'),
    ("Raporlar ekranında neler yapılır?", "Yönetici Özeti, Teknik Kontrol ve Kayıp Kaynakları şablonlarıyla rapor hazırlanır, düzenlenir, kaydedilir ve yazdırılır.", 'raporlar'),
    ("Fatura nasıl eklenir?", "Fatura ekle düğmesiyle dönem, okuma süresi, kWh, toplam tutar ve reaktif bedeli girin veya CSV içe aktarın.", 'genel'),
    ("CSV ile fatura nasıl içe aktarılır?", "Fatura ekle formunda CSV seçeneğiyle noktalı virgüllü dosya yüklenir; geçersiz satırlar işaretlenir.", 'genel'),
    ("Faturalarım nerede saklanır?", "Tarayıcınızda (localStorage) saklanır; sunucuya gönderilmez."),
    ("Tarayıcı verisini silersem ne olur?", "Girdiğiniz faturalar, görevler ve raporlar silinir; demo veri yeniden görünür."),
    ("Tesis nasıl değiştirilir?", "Üst çubuktaki tesis seçiciden; Ayarlar'dan yeni tesis eklenebilir.", 'ayarlar'),
    ("Dönem nasıl seçilir?", "Genel Bakış ve diğer ekranlardaki dönem seçicisinden fatura ayı seçilir.", 'genel'),
    ("Görev nasıl oluşturulur?", "Görevler ekranından manuel veya şablonla; ayrıca Kayıp Kaynakları'ndan bulgudan oluşturulur.", 'gorevler'),
    ("Göreve ajan nasıl atanır?", "Görev oluştururken veya devrederken sorumlu olarak bir uzman ajan seçilir.", 'gorevler'),
    ("Görev yol haritası nedir?", "Hazırla, Analiz Et, Doğrula, Kapat adımlarından oluşan dört adımlı ilerleme listesidir.", 'gorevler'),
    ("Rapor nasıl yazdırılır?", "Raporlar ekranında yazdırma görünümü açılır ve tarayıcı yazdırma özelliği kullanılır.", 'raporlar'),
    ("Özet ve detaylı rapor farkı nedir?", "Özet kısa bulguları, detaylı rapor ek fark ve kontrol maddelerini içerir.", 'raporlar'),
    ("Kayıtlı raporu nasıl açarım?", "Raporlar ekranındaki geçmiş listesinden raporu seçin.", 'raporlar'),
    ("Yönetici Ajanı ne yapar?", "Sabah Enerji Kontrolü'nde dört uzman ajanın sonucunu toplayıp öncelikli aksiyonu önerir.", 'bugun'),
    ("Reaktif Bedel Ajanı ne yapar?", "Reaktif bedel artışını, payını ve kompanzasyon kontrol önerisini yerel kurallarla analiz eder.", 'gorevler'),
    ("Fatura Maliyet Ajanı ne yapar?", "Birim maliyet değişimini ve fatura tutarı farkının kaynağını inceler.", 'gorevler'),
    ("Sayaç ve Tüketim Ajanı ne yapar?", "Okuma süresi ve günlük tüketim tutarlılığını kontrol eder.", 'gorevler'),
    ("Fatura Veri Kalitesi Ajanı ne yapar?", "Eksik ay, yinelenen dönem ve geçersiz veri satırlarını denetler.", 'gorevler'),
    ("Ajanlar internete bağlı mı çalışır?", "Hayır; yerel kurallarla tarayıcıda çalışırlar, dış model kullanmazlar."),
    ("Sabah Enerji Kontrolü ne zaman çalışır?", "09.00 TSİ oturumu uygulamada elle başlatılır; otomatik zamanlama yoktur.", 'bugun'),
    ("Demo şirket kimdir?", "Kurgu şirket Kuzeyova Endüstri ve Lojistik A.Ş.; tesisleri Bursa, İzmir ve Ankara."),
    ("Örnek verilerde kaç tesis var?", "3 tesis: Bursa Dokuma Atölyesi, İzmir Soğuk Zincir Deposu, Ankara Operasyon Kampüsü."),
    ("Örnek verileri nasıl kapatırım?", "Ayarlar'daki örnek veri anahtarıyla kapatılır.", 'ayarlar'),
    ("Karşılaştırma modunu nasıl değiştiririm?", "Ayarlar'dan ardışık ay veya yıllık karşılaştırma seçilir.", 'ayarlar'),
    ("Asistan nasıl çalışır?", "Seçili tesis ve dönemdeki canlı hesaplardan yanıt üretir, dayanak rakamları gösterir ve ilgili ekrana yönlendirir."),
    ("Asistan hangi soruları yanıtlar?", "Fatura artışı, reaktif pay, tüketim değişimi, tesis kıyası ve görev önceliği gibi sorular ile genel enerji bilgisi."),
    ("Asistan veri bulamazsa ne yapar?", "Hangi tesis ve ay faturasının gerektiğini söyler, fatura ekleme ekranına yönlendirir."),
    ("Asistan harici yapay zekâ kullanıyor mu?", "Hayır; ilk sürüm tarayıcıda yerel hesaplamayla çalışır, dış servis yoktur."),
    ("Mobilde VoltShield kullanılabilir mi?", "Evet, 320 ve 390 piksel genişlikte yerel olarak sınanmıştır."),
]
for item in kul:
    q, a = item[0], item[1]
    g(q, a, item[2] if len(item) > 2 else 'genel')

for q, a, sc in G:
    add(q, a, sc, 'Genel bilgi ve kullanım')

# ---------- Tamamlama / kesme ----------
seen, uniq = set(), []
for row in qa:
    if row[0] in seen:
        continue
    seen.add(row[0])
    uniq.append(row)
EXTRA = [
    ("Reaktif bedel nedeniyle hangi ay en pahalı oldu?", "Bursa Ağustos 2026: 29.800 TL reaktif bedel, %28,5 pay.", 'kayip', 'Reaktif bedel'),
]
uniq = [r for r in uniq if 'tüketimi' not in r[0] or 'ayına göre nasıl değişti' not in r[0]]
uniq = [r for r in uniq if not (r[0].endswith('reaktif bedel payı yüksek mi?') and any(p in r[0] for p in ('Mayıs', 'Haziran', 'Temmuz')))]
uniq += EXTRA
print('uretilen benzersiz:', len(uniq))
ndemo = sum(1 for r in uniq if r[3] != 'Genel bilgi ve kullanım')
ngen = len(uniq) - ndemo
print('demo:', ndemo, 'genel:', ngen)
final = uniq[:500]
assert len(final) == 500, len(final)

# ---------- JSON ----------
kb = [dict(id=f"QA-{i + 1:03d}", question=q, answer=a, targetScreen=sc, category=cat) for i, (q, a, sc, cat) in enumerate(final)]
os.makedirs(os.path.join(ROOT, 'src', 'data'), exist_ok=True)
with open(os.path.join(ROOT, 'src', 'data', 'assistantKnowledgeBase.json'), 'w', encoding='utf-8') as f:
    json.dump(kb, f, ensure_ascii=False, indent=1)

# ---------- XLSX (sadece standart kutuphane) ----------
rows = [('Soru', 'Cevap')] + [(q, a) for q, a, _, _ in final]


def cell(ref, text, style):
    return f'<c r="{ref}" t="inlineStr" s="{style}"><is><t xml:space="preserve">{escape(text)}</t></is></c>'


sheet_rows = []
for i, (q, a) in enumerate(rows, start=1):
    st = 1 if i == 1 else 2
    sheet_rows.append(f'<row r="{i}">{cell("A" + str(i), q, st)}{cell("B" + str(i), a, st)}</row>')
sheet = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
         '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
         '<cols><col min="1" max="1" width="60" customWidth="1"/><col min="2" max="2" width="110" customWidth="1"/></cols>'
         '<sheetData>' + ''.join(sheet_rows) + '</sheetData></worksheet>')
styles = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
          '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>'
          '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
          '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
          '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
          '<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
          '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>'
          '</styleSheet>')
files = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Soru-Cevap" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/styles.xml': styles,
    'xl/worksheets/sheet1.xml': sheet,
}
os.makedirs(os.path.join(ROOT, 'docs'), exist_ok=True)
out = os.path.join(ROOT, 'docs', 'voltshield-500-soru-cevap.xlsx')
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for name, content in files.items():
        z.writestr(name, content)
print('yazildi:', out)
