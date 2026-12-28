# ChatCam APK बनाने का तरीका (मोबाइल + GitHub Actions)

1. इस ZIP को extract करें।
2. GitHub पर नया repository बनाएं और इस ZIP के अंदर की सभी files repository में upload करें (ZIP को repository में अकेले upload न करें)।
3. Repository में `Actions` खोलें। यदि GitHub workflow चलाने की अनुमति मांगे तो enable करें।
4. `Build ChatCam Android APK` workflow चुनें और `Run workflow` दबाएं।
5. Build सफल होने पर उसी workflow run के नीचे `Artifacts` में `ChatCam-debug-apk` मिलेगा। उसे डाउनलोड करके extract करें।
6. `app-debug.apk` को Android फोन में install करें।

## जरूरी सीमाएं
- यह Debug APK है, Play Store release/signing वाला APK नहीं।
- कैमरा/माइक्रोफोन permissions manifest में जोड़ी गई हैं। Android पहली बार अनुमति मांगेगा।
- इस प्रोजेक्ट में `server.ts` पर चलने वाले `/api/...` endpoints हैं। APK में Express server अपने-आप नहीं चलता। इसलिए Gemini AI assistant और दूसरे server-side API features के लिए Node server को अलग से online host करना होगा और frontend API base URL को उस hosted server से जोड़ना होगा। Firebase वाले features के लिए सही Firebase project/config और security rules भी जरूरी हैं।
- `GEMINI_API_KEY` को APK में न डालें। इसे केवल सुरक्षित server environment secret में रखें।
