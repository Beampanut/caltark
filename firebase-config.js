// 1) console.firebase.google.com > สร้างโปรเจกต์ > เพิ่ม Web app แล้วคัดลอกค่า config มาวางแทน null
// 2) Authentication > Sign-in method > เปิด Email/Password
// 3) Firestore Database > Create > แท็บ Rules วางกฎนี้:
//
// rules_version = '2';
// service cloud.firestore {
//   match /databases/{db}/documents {
//     match /users/{uid} { allow read, write: if request.auth != null && request.auth.uid == uid; }
//     match /errorLogs/{id} { allow create: if request.auth != null && request.resource.data.uid == request.auth.uid; }
//   }
// }
//
// ตัวอย่าง: const FIREBASE_CONFIG = { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." };
const FIREBASE_CONFIG = null;
