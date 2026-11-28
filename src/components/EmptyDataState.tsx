import React from 'react';
import { FilePlus2, RotateCcw } from 'lucide-react';
import { useVoltShield } from '../context/VoltShieldContext';

interface EmptyDataStateProps {
  title?: string;
}

export function EmptyDataState({ title = 'Henüz fatura kaydı bulunmuyor' }: EmptyDataStateProps) {
  const { openAddModal, resetToSampleData } = useVoltShield();

  return (
    <section className="bg-surface-container-lowest border border-outline-variant rounded-xl p-8 flex flex-col items-start gap-4 max-w-2xl">
      <h2 className="font-headline text-[20px] font-semibold text-on-surface">
        {title}
      </h2>
      <p className="font-body text-[14px] text-on-surface-variant leading-relaxed">
        Örnek veriler kapatıldı ve henüz manuel fatura kaydı eklenmedi. Dönem
        karşılaştırması, kayıp kaynağı tespiti ve rapor taslaklarını görmek için
        ilk faturanızı ekleyebilir veya örnek veriyi yeniden açabilirsiniz.
      </p>
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-on-primary font-label text-[14px] font-semibold hover:bg-on-primary-container transition-colors duration-120 cursor-pointer"
        >
          <FilePlus2 className="w-4 h-4" aria-hidden="true" />
          <span>İlk faturayı ekle</span>
        </button>
        <button
          type="button"
          onClick={resetToSampleData}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-on-surface font-label text-[14px] font-semibold hover:bg-surface-container-low transition-colors duration-120 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          <span>Örnek veriyi geri yükle</span>
        </button>
      </div>
    </section>
  );
}
