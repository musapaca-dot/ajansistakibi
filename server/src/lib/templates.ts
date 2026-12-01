// İş tipi şablonları: yeni iş açılırken varsayılan görevler (gün = teslimden kaç gün önce bitmeli)
export const JOB_TYPES: Record<string, { label: string; tasks: { title: string; daysBeforeDue: number; hours: number }[] }> = {
  genel: { label: 'Genel', tasks: [] },
  tv_filmi: {
    label: 'TV / Dijital film',
    tasks: [
      { title: 'Brief toplantısı', daysBeforeDue: 40, hours: 2 },
      { title: 'Fikir geliştirme', daysBeforeDue: 33, hours: 24 },
      { title: 'Senaryo ve storyboard', daysBeforeDue: 28, hours: 16 },
      { title: 'İç sunum (kreatif direktör)', daysBeforeDue: 26, hours: 3 },
      { title: 'Müşteri sunumu', daysBeforeDue: 24, hours: 4 },
      { title: 'Prodüksiyon teklifleri', daysBeforeDue: 20, hours: 6 },
      { title: 'PPM (çekim öncesi toplantı)', daysBeforeDue: 15, hours: 4 },
      { title: 'Çekim', daysBeforeDue: 12, hours: 16 },
      { title: 'Post prodüksiyon ve kurgu onayı', daysBeforeDue: 4, hours: 12 },
      { title: 'Final teslim ve yayın kopyaları', daysBeforeDue: 0, hours: 4 },
    ],
  },
  sosyal_aylik: {
    label: 'Sosyal medya (aylık)',
    tasks: [
      { title: 'Aylık içerik takvimi', daysBeforeDue: 20, hours: 6 },
      { title: 'Metinler', daysBeforeDue: 15, hours: 10 },
      { title: 'Tasarımlar ve videolar', daysBeforeDue: 10, hours: 30 },
      { title: 'İç onay', daysBeforeDue: 8, hours: 2 },
      { title: 'Müşteri onayı', daysBeforeDue: 5, hours: 2 },
      { title: 'Yayın planlama', daysBeforeDue: 1, hours: 3 },
    ],
  },
  ooh: {
    label: 'Açık hava / Basılı',
    tasks: [
      { title: 'Fikir ve ana görsel', daysBeforeDue: 14, hours: 16 },
      { title: 'Müşteri sunumu', daysBeforeDue: 10, hours: 3 },
      { title: 'Adaptasyonlar', daysBeforeDue: 5, hours: 12 },
      { title: 'Baskı dosyaları ve kontrol', daysBeforeDue: 1, hours: 4 },
    ],
  },
  dijital_kampanya: {
    label: 'Dijital kampanya',
    tasks: [
      { title: 'Strateji ve medya planı girdisi', daysBeforeDue: 20, hours: 8 },
      { title: 'Kreatif fikir', daysBeforeDue: 15, hours: 16 },
      { title: 'Banner ve video setleri', daysBeforeDue: 7, hours: 24 },
      { title: 'Müşteri onayı', daysBeforeDue: 4, hours: 2 },
      { title: 'Trafik ve yayına alma', daysBeforeDue: 0, hours: 4 },
    ],
  },
  sunum: {
    label: 'Sunum / Pitch',
    tasks: [
      { title: 'Araştırma ve içgörü', daysBeforeDue: 12, hours: 16 },
      { title: 'Strateji', daysBeforeDue: 9, hours: 12 },
      { title: 'Kreatif fikirler', daysBeforeDue: 5, hours: 24 },
      { title: 'Sunum dosyası', daysBeforeDue: 2, hours: 10 },
      { title: 'Prova', daysBeforeDue: 1, hours: 3 },
    ],
  },
};

export const STAGES = ['brief', 'fikir', 'ic_onay', 'musteri_sunumu', 'revizyon', 'final', 'yayin', 'kapandi'] as const;
