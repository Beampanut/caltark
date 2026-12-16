// Login + ซิงก์ข้อมูล (API Key ของ Gemini ไม่ถูกส่งขึ้นคลาวด์)
const Cloud = (() => {
  const OWNER = 'naen_khap_owner_v1', DIRTY = 'naen_khap_dirty_v1';
  const $ = id => document.getElementById(id);
  let auth, db, user = null, unsubscribe = null, linked = false, sent = 0;

  const status = msg => { $('accountStatus').textContent = msg; };
  const data = () => ({ profile, foods: foodLogs, weights: weightLogs });

  function saveLocal() {
    localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(profile));
    localStorage.setItem(STORAGE_KEYS.FOOD_LOGS, JSON.stringify(foodLogs));
    localStorage.setItem(STORAGE_KEYS.WEIGHT_LOGS, JSON.stringify(weightLogs));
  }

  async function push() {
    if (!user || !linked) return;
    const uid = user.uid;
    const snapshot = JSON.stringify(data());
    status('กำลังซิงก์...');
    try {
      await db.collection('users').doc(uid).set(JSON.parse(snapshot));
      if (snapshot === JSON.stringify(data())) localStorage.removeItem(DIRTY);
      status('ซิงก์แล้ว');
    } catch (e) {
      Logger.add('error', `ซิงก์ไม่สำเร็จ: ${e.code || e.message}`);
      status('ซิงก์ไม่สำเร็จ จะลองใหม่เมื่อมีการบันทึกหรือเปิดแอปอีกครั้ง');
    }
  }

  function receive(doc) {
    if (doc.metadata.fromCache || doc.metadata.hasPendingWrites) return;
    const remote = doc.data();
    const owner = localStorage.getItem(OWNER);
    const first = owner !== user.uid;
    linked = true;
    localStorage.setItem(OWNER, user.uid);

    // ข้อมูลในเครื่องเป็นของบัญชีอื่น ห้ามนำมารวม
    if (owner && first) {
      profile = { ...defaultProfile };
      foodLogs = [];
      weightLogs = [{ date: getTodayString(), weight: defaultProfile.weight }];
      localStorage.removeItem(DIRTY);
    }

    if (!remote || (!first && localStorage.getItem(DIRTY))) { saveLocal(); push(); }
    else {
      // login ครั้งแรกบนเครื่องนี้: รวมประวัติที่มีอยู่เข้ากับคลาวด์
      const keep = first && !owner;
      const merge = (mine, theirs, key) => [...new Map([...mine, ...theirs].map(x => [x[key], x])).values()];
      const hadWeights = localStorage.getItem(STORAGE_KEYS.WEIGHT_LOGS);
      profile = { ...defaultProfile, ...remote.profile };
      foodLogs = keep ? merge(foodLogs, remote.foods, 'id').sort((a, b) => a.id - b.id) : remote.foods;
      weightLogs = keep && hadWeights
        ? merge(weightLogs, remote.weights, 'date').sort((a, b) => a.date.localeCompare(b.date))
        : remote.weights;
      saveLocal();
      if (keep) push(); else status('ซิงก์แล้ว');
    }
    draftAvatar = profile.avatar || '';
    renderAll();
  }

  function onUser(next) {
    if (unsubscribe) unsubscribe();
    user = next;
    linked = false;
    $('loginForm').classList.toggle('hidden', !!user);
    $('accountSignedIn').classList.toggle('hidden', !user);
    Logger.add('info', user ? 'เข้าสู่ระบบแล้ว' : 'ยังไม่ได้เข้าสู่ระบบ');
    if (!user) return status('เข้าสู่ระบบเพื่อให้ข้อมูลตามไปทุกเครื่อง');
    $('accountEmail').textContent = user.email;
    status('กำลังโหลดข้อมูล...');
    unsubscribe = db.collection('users').doc(user.uid)
      .onSnapshot({ includeMetadataChanges: true }, receive, e => {
        Logger.add('error', `โหลดข้อมูลไม่สำเร็จ: ${e.code}`);
        status('โหลดข้อมูลจากคลาวด์ไม่สำเร็จ');
      });
  }

  const messages = {
    'auth/invalid-credential': 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
    'auth/email-already-in-use': 'อีเมลนี้สมัครแล้ว ให้กดเข้าสู่ระบบ',
    'auth/weak-password': 'รหัสผ่านต้องยาวอย่างน้อย 6 ตัว',
    'auth/invalid-email': 'รูปแบบอีเมลไม่ถูกต้อง',
    'auth/missing-password': 'กรุณาใส่รหัสผ่าน',
    'auth/network-request-failed': 'เชื่อมต่ออินเทอร์เน็ตไม่ได้'
  };

  async function run(action) {
    try { await action($('loginEmail').value.trim(), $('loginPassword').value); }
    catch (e) {
      Logger.add('warn', `auth: ${e.code}`);
      showToast(messages[e.code] || 'ทำรายการไม่สำเร็จ ดูรายละเอียดใน log', 'error');
    }
  }

  function init() {
    $('copyLogBtn').onclick = async () => {
      $('logView').value = Logger.text();
      $('logView').classList.remove('hidden');
      try { await navigator.clipboard.writeText(Logger.text()); showToast('คัดลอก log แล้ว'); }
      catch { $('logView').select(); }
    };
    $('clearLogBtn').onclick = () => { Logger.clear(); $('logView').value = ''; showToast('ล้าง log แล้ว'); };

    if (!FIREBASE_CONFIG || typeof firebase === 'undefined') {
      $('loginForm').classList.add('hidden');
      return status(FIREBASE_CONFIG ? 'โหลดระบบ login ไม่สำเร็จ ลองเปิดแอปใหม่' : 'ยังไม่ได้ตั้งค่า Firebase ข้อมูลเก็บในเครื่องนี้เท่านั้น');
    }
    firebase.initializeApp(FIREBASE_CONFIG);
    auth = firebase.auth();
    db = firebase.firestore();

    $('loginForm').onsubmit = e => { e.preventDefault(); run((m, p) => auth.signInWithEmailAndPassword(m, p)); };
    $('signupBtn').onclick = () => run((m, p) => auth.createUserWithEmailAndPassword(m, p));
    $('resetBtn').onclick = () => run(async m => {
      await auth.sendPasswordResetEmail(m);
      showToast('ส่งลิงก์ตั้งรหัสใหม่ไปที่อีเมลแล้ว');
    });
    $('logoutBtn').onclick = () => {
      if (localStorage.getItem(DIRTY)) { push(); return showToast('ยังซิงก์ไม่เสร็จ ลองอีกครั้งเมื่อมีเน็ต', 'error'); }
      auth.signOut();
    };

    // ส่ง error ขึ้น Firestore ให้เจ้าของเว็บเปิดดูได้ (จำกัด 20 รายการต่อการเปิดแอป)
    Logger.onError = entry => {
      if (!user || sent >= 20) return;
      sent++;
      db.collection('errorLogs').add({ ...entry, uid: user.uid, ua: navigator.userAgent }).catch(() => {});
    };
    auth.onAuthStateChanged(onUser);
    addEventListener('online', push);
  }

  init();
  window.cloudReady = true;
  return { changed() { localStorage.setItem(DIRTY, '1'); push(); } };
})();
