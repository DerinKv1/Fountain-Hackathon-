# VoltShield uzman ajanları

Yönetici ajan soruya göre **Maliyet**, **Reaktif enerji**, **Sayaç okuma** ve **Veri kalitesi** uzmanlarını seçer. Birden fazla uzman gerektiğinde model çağrıları paralel ilerler. Yönetici bulguları Türkçe bir yanıtta birleştirir. Yanıtın altında katkı sağlayan uzmanlar, tesis ve dönem görünür.

## Kurulum

1. Proje kökündeki `.env.local` dosyasına `OPENAI_API_KEY=your-api-key` ekleyin.
2. PowerShell’de `npm.cmd run dev` çalıştırın ve [VoltShield](http://localhost:3000) içindeki **Asistan** ekranını açın.
3. **Uzman ajanlar** seçeneğini açın. Ajan modu seçili tesise ve fatura dönemine bağlıdır. OpenAI kullanımı API hesabınıza ücret yansıtabilir.

Uzman modu varsayılan olarak kapalıdır. Açıldığında soru ve seçili tesisin ilgili hesaplanmış özetleri gönderilir. Uygulama bu özetlere tesis adı, ham fatura, görev adları, sorumlu adları veya sohbet geçmişi eklemez. Tesis kıyasları ve başka kayıtlı tesisleri adlandıran sorular yerel asistan üzerinden yanıtlanır. Bağlantı sorunu olduğunda yerel asistan devreye girer.

Telefon gibi başka bir ağ cihazından ajanları kullanmak için telefonun güvendiği bir HTTPS sertifikasını `VOLT_HTTPS_CERT_FILE` ve `VOLT_HTTPS_KEY_FILE` ile, ayrı erişim kodunu `VOLT_ASSISTANT_LAN_CODE` ile tanımlayın. Kod, 16–128 yazdırılabilir ASCII karakteri içermeli ve API anahtarından farklı olmalıdır. HTTPS adresini telefonda açıp erişim kodunu Asistan ekranında girin. HTTP bağlantısında yerel asistan kullanılabilir.

API rotası Vite geliştirme ve yerel önizleme sunucularında çalışır. Statik `dist/` dağıtımında yerel asistan kullanılır.

[OpenAI Responses API](https://developers.openai.com/api/reference/resources/responses/methods/create)
