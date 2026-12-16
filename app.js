// ==========================================
// 1. STATE & DEFAULT PROFILE (Male, 176cm, 76.2kg)
// ==========================================
const STORAGE_KEYS = {
  PROFILE: 'naen_khap_profile_v1',
  FOOD_LOGS: 'naen_khap_foods_v1',
  WEIGHT_LOGS: 'naen_khap_weights_v1',
  API_KEY: 'naen_khap_gemini_key_v1'
};

const defaultProfile = {
  name: 'MEMBER',
  avatar: '',
  height: 176,
  weight: 76.2,
  age: 23,
  activity: 1.55,
  goalLossKg: 1.0,
  goalDays: 30,
  startDate: new Date().toISOString().split('T')[0],
  startWeight: 76.2
};

let profile = {
  ...defaultProfile,
  ...(JSON.parse(localStorage.getItem(STORAGE_KEYS.PROFILE)) || {})
};
let foodLogs = JSON.parse(localStorage.getItem(STORAGE_KEYS.FOOD_LOGS)) || [];
let weightLogs = JSON.parse(localStorage.getItem(STORAGE_KEYS.WEIGHT_LOGS)) || [
  { date: defaultProfile.startDate, weight: defaultProfile.weight }
];
let currentBase64Image = null;
let weightChartInstance = null;
let isProfileUnlocked = false;

// ==========================================
// 2. DOM ELEMENTS
// ==========================================
const el = {
  appHeader: document.getElementById('appHeader'),
  splashScreen: document.getElementById('splashScreen'),
  toastContainer: document.getElementById('toastContainer'),
  currentDateText: document.getElementById('currentDateText'),
  headerBmiBadge: document.getElementById('headerBmiBadge'),
  headerAvatarBtn: document.getElementById('headerAvatarBtn'),
  headerAvatarImg: document.getElementById('headerAvatarImg'),
  headerAvatarInitial: document.getElementById('headerAvatarInitial'),

  eatenCalText: document.getElementById('eatenCalText'),
  targetCalText: document.getElementById('targetCalText'),
  remainingCalText: document.getElementById('remainingCalText'),
  calProgressBar: document.getElementById('calProgressBar'),
  tdeeText: document.getElementById('tdeeText'),
  deficitText: document.getElementById('deficitText'),

  // AI Mode & Inputs
  modeBtns: document.querySelectorAll('.mode-btn'),
  modePhoto: document.getElementById('mode-photo'),
  modeText: document.getElementById('mode-text'),
  foodCameraInput: document.getElementById('foodCameraInput'),
  foodGalleryInput: document.getElementById('foodGalleryInput'),
  pickCameraBtn: document.getElementById('pickCameraBtn'),
  pickGalleryBtn: document.getElementById('pickGalleryBtn'),
  uploadArea: document.getElementById('uploadArea'),
  uploadPlaceholder: document.getElementById('uploadPlaceholder'),
  imagePreview: document.getElementById('imagePreview'),
  photoExtraNoteInput: document.getElementById('photoExtraNoteInput'),
  analyzePhotoBtn: document.getElementById('analyzePhotoBtn'),
  clearImageBtn: document.getElementById('clearImageBtn'),
  mealTextInput: document.getElementById('mealTextInput'),
  analyzeTextBtn: document.getElementById('analyzeTextBtn'),

  aiStatusBox: document.getElementById('aiStatusBox'),
  aiNoteText: document.getElementById('aiNoteText'),
  foodForm: document.getElementById('foodForm'),
  foodNameInput: document.getElementById('foodNameInput'),
  foodCalInput: document.getElementById('foodCalInput'),
  foodList: document.getElementById('foodList'),
  clearTodayBtn: document.getElementById('clearTodayBtn'),

  // Stats & Weight
  goalStatusTag: document.getElementById('goalStatusTag'),
  weightForm: document.getElementById('weightForm'),
  newWeightInput: document.getElementById('newWeightInput'),
  statStartWeight: document.getElementById('statStartWeight'),
  statCurrentWeight: document.getElementById('statCurrentWeight'),
  statBmi: document.getElementById('statBmi'),
  statBmiCategory: document.getElementById('statBmiCategory'),
  weightHistoryList: document.getElementById('weightHistoryList'),

  // Profile & Settings
  profileAvatarLabel: document.getElementById('profileAvatarLabel'),
  avatarInput: document.getElementById('avatarInput'),
  profileAvatarImg: document.getElementById('profileAvatarImg'),
  profileAvatarInitial: document.getElementById('profileAvatarInitial'),
  toggleProfileLockBtn: document.getElementById('toggleProfileLockBtn'),
  changeAvatarBtn: document.getElementById('changeAvatarBtn'),
  removeAvatarBtn: document.getElementById('removeAvatarBtn'),
  profileLockBadge: document.getElementById('profileLockBadge'),
  profileFieldset: document.getElementById('profileFieldset'),
  displayProfileName: document.getElementById('displayProfileName'),
  displayProfileSub: document.getElementById('displayProfileSub'),
  profileForm: document.getElementById('profileForm'),
  displayNameInput: document.getElementById('displayNameInput'),
  heightInput: document.getElementById('heightInput'),
  weightInput: document.getElementById('weightInput'),
  ageInput: document.getElementById('ageInput'),
  activitySelect: document.getElementById('activitySelect'),
  goalLossInput: document.getElementById('goalLossInput'),
  goalDaysInput: document.getElementById('goalDaysInput'),
  planAnalysisBox: document.getElementById('planAnalysisBox'),

  // Hidden API Modal
  openApiModalBtn: document.getElementById('openApiModalBtn'),
  apiStatusDot: document.getElementById('apiStatusDot'),
  apiModalBackdrop: document.getElementById('apiModalBackdrop'),
  closeApiModalBtn: document.getElementById('closeApiModalBtn'),
  apiKeyInput: document.getElementById('apiKeyInput'),
  saveApiKeyBtn: document.getElementById('saveApiKeyBtn'),
  removeApiKeyBtn: document.getElementById('removeApiKeyBtn')
};

// ==========================================
// 3. SPLASH & MINIMAL TOAST POPUP
// ==========================================
function dismissSplashScreen() {
  if (!el.splashScreen) return;
  setTimeout(() => {
    el.splashScreen.classList.add('fade-out');
  }, 550);
}

function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'error' : ''}`;
  toast.innerHTML = `
    <span class="toast-dot"></span>
    <span>${escapeHtml(message)}</span>
  `;
  el.toastContainer.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.add('show');
  });

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 260);
  }, 2600);
}

// ==========================================
// 4. NUTRITION & BMI CALCULATIONS (Male Formula)
// ==========================================
function calculateMetrics(p) {
  const heightM = p.height / 100;
  const bmi = p.weight / (heightM * heightM);

  let bmiCategory = 'สมส่วน';
  if (bmi < 18.5) bmiCategory = 'น้ำหนักน้อย';
  else if (bmi < 23.0) bmiCategory = 'สมส่วน';
  else if (bmi < 25.0) bmiCategory = 'ท้วมระดับ 1';
  else if (bmi < 30.0) bmiCategory = 'อ้วนระดับ 2';
  else bmiCategory = 'อ้วนมาก';

  // สูตร Mifflin-St Jeor สำหรับผู้ชาย: (10 × กก.) + (6.25 × ซม.) - (5 × อายุ) + 5
  const bmr = (10 * p.weight) + (6.25 * p.height) - (5 * p.age) + 5;
  const tdee = Math.round(bmr * p.activity);

  const totalDeficitNeeded = p.goalLossKg * 7700;
  const dailyDeficit = p.goalDays > 0 ? Math.round(totalDeficitNeeded / p.goalDays) : 0;
  const targetCalories = Math.max(1200, tdee - dailyDeficit);
  const targetWeight = Number((p.startWeight - p.goalLossKg).toFixed(1));

  return {
    bmi: bmi.toFixed(1),
    bmiCategory,
    bmr: Math.round(bmr),
    tdee,
    dailyDeficit,
    targetCalories,
    targetWeight
  };
}

// ==========================================
// 5. UI RENDERING & PROFILE LOCK GUARD
// ==========================================
function getTodayString() {
  return new Date().toISOString().split('T')[0];
}

function formatThaiDate(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
}

function switchTab(targetId) {
  if (targetId !== 'tab-settings' && isProfileUnlocked) {
    setProfileLockState(false, false);
  }

  document.querySelectorAll('.nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.target === targetId);
  });
  document.querySelectorAll('.tab-view').forEach(v => {
    v.classList.toggle('active', v.id === targetId);
  });
}

function setProfileLockState(unlocked, notify = true) {
  isProfileUnlocked = Boolean(unlocked);
  el.profileFieldset.disabled = !isProfileUnlocked;
  el.avatarInput.disabled = !isProfileUnlocked;
  el.profileAvatarLabel.classList.toggle('locked', !isProfileUnlocked);
  el.changeAvatarBtn.classList.toggle('hidden', !isProfileUnlocked);
  el.removeAvatarBtn.classList.toggle('hidden', !isProfileUnlocked || !profile.avatar);

  if (isProfileUnlocked) {
    el.profileLockBadge.textContent = 'ปลดล็อกแล้ว';
    el.toggleProfileLockBtn.textContent = 'ล็อกกลับ';
    el.toggleProfileLockBtn.className = 'btn btn-ghost btn-sm';
    if (notify) showToast('ปลดล็อกโหมดแก้ไขโปรไฟล์แล้ว');
  } else {
    el.profileLockBadge.textContent = 'ล็อกอยู่';
    el.toggleProfileLockBtn.textContent = 'ปลดล็อกเพื่อแก้ไข';
    el.toggleProfileLockBtn.className = 'btn btn-dark btn-sm';
    el.avatarInput.value = '';
    if (notify) showToast('ล็อกข้อมูลโปรไฟล์เรียบร้อย');
  }
}

function renderProfileIdentity() {
  const cleanName = (profile.name || 'MEMBER').trim();
  const initial = cleanName.charAt(0).toUpperCase() || 'M';

  el.displayProfileName.textContent = cleanName;
  el.displayProfileSub.textContent = `ชาย • ${profile.height} ซม. • ${profile.weight} กก.`;
  el.headerAvatarInitial.textContent = initial;
  el.profileAvatarInitial.textContent = initial;

  if (profile.avatar) {
    el.headerAvatarImg.src = profile.avatar;
    el.headerAvatarImg.classList.remove('hidden');
    el.headerAvatarInitial.classList.add('hidden');

    el.profileAvatarImg.src = profile.avatar;
    el.profileAvatarImg.classList.remove('hidden');
    el.profileAvatarInitial.classList.add('hidden');
    el.removeAvatarBtn.classList.toggle('hidden', !isProfileUnlocked);
  } else {
    el.headerAvatarImg.classList.add('hidden');
    el.headerAvatarInitial.classList.remove('hidden');

    el.profileAvatarImg.classList.add('hidden');
    el.profileAvatarInitial.classList.remove('hidden');
    el.removeAvatarBtn.classList.add('hidden');
  }
}

function renderAll() {
  const metrics = calculateMetrics(profile);
  const today = getTodayString();

  el.currentDateText.textContent = formatThaiDate(today);
  el.headerBmiBadge.textContent = `BMI ${metrics.bmi}`;
  renderProfileIdentity();

  const todaysFoods = foodLogs.filter(item => item.date === today);
  const eaten = todaysFoods.reduce((sum, item) => sum + Number(item.calories), 0);
  const remaining = metrics.targetCalories - eaten;
  const percent = Math.min(100, Math.round((eaten / metrics.targetCalories) * 100));

  el.eatenCalText.textContent = eaten.toLocaleString();
  el.targetCalText.textContent = metrics.targetCalories.toLocaleString();
  el.remainingCalText.textContent = remaining.toLocaleString();
  el.remainingCalText.classList.toggle('over', remaining < 0);

  el.calProgressBar.style.width = `${percent}%`;
  el.calProgressBar.classList.toggle('over', eaten > metrics.targetCalories);
  el.tdeeText.textContent = metrics.tdee.toLocaleString();
  el.deficitText.textContent = metrics.dailyDeficit.toLocaleString();

  el.foodList.innerHTML = '';
  if (todaysFoods.length === 0) {
    el.foodList.innerHTML = `<li class="empty-state">ยังไม่มีรายการอาหารที่บันทึกในวันนี้</li>`;
  } else {
    todaysFoods.slice().reverse().forEach(item => {
      const li = document.createElement('li');
      li.className = 'food-item';
      li.innerHTML = `
        <div class="food-item-info">
          <span>${escapeHtml(item.name)}</span>
          <span class="food-item-time">${item.time}</span>
        </div>
        <div class="food-item-right">
          <span class="food-cal">${Number(item.calories).toLocaleString()} kcal</span>
          <button type="button" class="del-btn" data-id="${item.id}" aria-label="ลบ">×</button>
        </div>
      `;
      el.foodList.appendChild(li);
    });
  }

  el.goalStatusTag.textContent = `เป้าหมาย ${metrics.targetWeight} kg`;
  el.statStartWeight.textContent = `${profile.startWeight} kg`;
  el.statCurrentWeight.textContent = `${profile.weight} kg`;
  el.statBmi.textContent = metrics.bmi;
  el.statBmiCategory.textContent = metrics.bmiCategory;

  renderWeightHistory();
  renderWeightChart(metrics);
  renderSettingsForm(metrics);
  updateApiStatus();
}

function renderWeightHistory() {
  el.weightHistoryList.innerHTML = '';
  weightLogs.slice().reverse().forEach((entry) => {
    const li = document.createElement('li');
    li.className = 'weight-item';
    li.innerHTML = `
      <span>${formatThaiDate(entry.date)}</span>
      <strong>${entry.weight.toFixed(1)} kg</strong>
    `;
    el.weightHistoryList.appendChild(li);
  });
}

function renderWeightChart(metrics) {
  const ctx = document.getElementById('weightChart').getContext('2d');
  if (weightChartInstance) {
    weightChartInstance.destroy();
  }

  const sortedLogs = [...weightLogs].sort((a, b) => a.date.localeCompare(b.date));
  const labels = sortedLogs.map(log => {
    const d = new Date(log.date);
    return `${d.getDate()}/${d.getMonth() + 1}`;
  });
  const actualData = sortedLogs.map(log => log.weight);
  const goalLineData = sortedLogs.map(() => metrics.targetWeight);

  weightChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'น้ำหนักจริง (kg)',
          data: actualData,
          borderColor: '#18181B',
          backgroundColor: 'rgba(24, 24, 27, 0.08)',
          borderWidth: 2.5,
          pointRadius: 4,
          pointBackgroundColor: '#18181B',
          tension: 0.25,
          fill: true
        },
        {
          label: 'เป้าหมาย (kg)',
          data: goalLineData,
          borderColor: '#16A34A',
          borderWidth: 1.5,
          borderDash: [5, 5],
          pointRadius: 0,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: true,
          labels: { boxWidth: 12, font: { size: 11 } }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 11 } } },
        y: {
          ticks: { font: { size: 11 } },
          suggestedMin: Math.min(...actualData, metrics.targetWeight) - 1,
          suggestedMax: Math.max(...actualData) + 1
        }
      }
    }
  });
}

function renderSettingsForm(metrics) {
  el.displayNameInput.value = profile.name || 'MEMBER';
  el.heightInput.value = profile.height;
  el.weightInput.value = profile.weight;
  el.ageInput.value = profile.age;
  el.activitySelect.value = profile.activity;
  el.goalLossInput.value = profile.goalLossKg;
  el.goalDaysInput.value = profile.goalDays;

  const safetyNote = metrics.dailyDeficit > 750
    ? 'คำเตือน: การลดพลังงานเกิน 750 kcal/วัน อาจทำให้ร่างกายอ่อนเพลีย ควรขยายระยะเวลาให้เหมาะสม'
    : 'แผนการลดน้ำหนักอยู่ในเกณฑ์ปลอดภัยและยั่งยืน';

  el.planAnalysisBox.innerHTML = `
    <strong>สรุปการวิเคราะห์ร่างกาย:</strong><br>
    ค่าเผาผลาญพื้นฐาน (BMR): ${metrics.bmr.toLocaleString()} kcal/วัน<br>
    พลังงานที่ใช้ทั้งหมด (TDEE): ${metrics.tdee.toLocaleString()} kcal/วัน<br>
    เป้าหมาย: ลด ${profile.goalLossKg} กก. ใน ${profile.goalDays} วัน (เหลือ ${metrics.targetWeight} กก.)<br>
    <strong>โควต้าแคลอรี่ที่แนะนำ: ${metrics.targetCalories.toLocaleString()} kcal/วัน</strong><br>
    <span style="color: #737373; font-size: 12px;">${safetyNote}</span>
  `;
}

// ==========================================
// 6. IMAGE PROCESSING & GEMINI 3.5 FLASH LITE AI
// ==========================================
function resizeImageToDataUrl(file, maxWidth = 800, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxWidth / img.width);
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function handleSelectedFoodImage(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    showToast('กรุณาเลือกไฟล์รูปภาพเท่านั้น', 'error');
    return;
  }

  try {
    const dataUrl = await resizeImageToDataUrl(file, 800, 0.8);
    currentBase64Image = dataUrl.split(',')[1];
    el.imagePreview.src = dataUrl;
    el.imagePreview.classList.remove('hidden');
    el.uploadPlaceholder.classList.add('hidden');
    el.clearImageBtn.classList.remove('hidden');
    el.analyzePhotoBtn.disabled = false;
    el.aiStatusBox.classList.add('hidden');
    showToast('เลือกรูปภาพพร้อมให้ AI วิเคราะห์แล้ว');
  } catch (err) {
    showToast('ไม่สามารถเปิดรูปภาพนี้ได้', 'error');
  }
}

async function callGemini(parts) {
  const apiKey = localStorage.getItem(STORAGE_KEYS.API_KEY);
  if (!apiKey) {
    throw new Error('ยังไม่ได้ตั้งค่า Gemini API Key');
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json'
        }
      })
    }
  );

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error?.message || `HTTP Error ${response.status}`);
  }

  const data = await response.json();
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  return JSON.parse(rawText);
}

async function analyzeFoodFromPhoto() {
  if (!currentBase64Image) return;

  const extraNote = el.photoExtraNoteInput.value.trim();
  el.analyzePhotoBtn.disabled = true;
  el.analyzePhotoBtn.textContent = 'กำลังวิเคราะห์...';
  showStatus('กำลังส่งภาพและรายละเอียดให้ AI ประเมินแคลอรี่...');

  const prompt = `วิเคราะห์อาหารในภาพนี้ร่วมกับรายละเอียดเพิ่มเติมของผู้ใช้
รายละเอียดเพิ่มเติมจากผู้ใช้: "${extraNote || 'ไม่มี'}"
ให้ประเมินชื่อเมนูอาหารภาษาไทยที่กระชับ (รวมเงื่อนไขปริมาณ/วิธีปรุงถ้ามี) และประเมินแคลอรี่รวมโดยประมาณ (ตัวเลขจำนวนเต็ม)
ตอบกลับเป็น JSON รูปแบบนี้เท่านั้น ห้ามมีข้อความอื่นหรือ markdown:
{"food_name": "ชื่อเมนู", "calories": 450, "note": "คำอธิบายส่วนประกอบและวิธีประเมินสั้นๆ 1 บรรทัด"}`;

  try {
    const parsed = await callGemini([
      { text: prompt },
      {
        inline_data: {
          mime_type: 'image/jpeg',
          data: currentBase64Image
        }
      }
    ]);

    el.foodNameInput.value = parsed.food_name || 'อาหารจากการวิเคราะห์';
    el.foodCalInput.value = parsed.calories || '';
    if (parsed.note) {
      el.aiNoteText.textContent = `รายละเอียด: ${parsed.note}`;
      el.aiNoteText.classList.remove('hidden');
    }
    showStatus('วิเคราะห์เสร็จสิ้น สามารถแก้ไขตัวเลขก่อนกดบันทึกได้');
    showToast('วิเคราะห์แคลอรี่จากภาพเรียบร้อย');
  } catch (error) {
    showStatus(`เกิดข้อผิดพลาด: ${error.message}`);
    showToast(error.message, 'error');
  } finally {
    el.analyzePhotoBtn.disabled = false;
    el.analyzePhotoBtn.textContent = 'วิเคราะห์จากรูป';
  }
}

async function analyzeFoodFromText() {
  const description = el.mealTextInput.value.trim();
  if (!description) {
    showToast('กรุณาพิมพ์รายละเอียดอาหารที่กินไปก่อน', 'error');
    return;
  }

  el.analyzeTextBtn.disabled = true;
  el.analyzeTextBtn.textContent = 'กำลังประเมิน...';
  showStatus('กำลังให้ AI ประเมินแคลอรี่เบื้องต้นจากข้อความ...');

  const prompt = `ผู้ใช้กินอาหารไปแล้วแต่ไม่ได้ถ่ายรูป ให้ประเมินแคลอรี่รวมโดยประมาณจากข้อความนี้
ข้อความที่ผู้ใช้พิมพ์: "${description}"
ให้สรุปชื่อเมนูภาษาไทยสั้นๆ และประเมินแคลอรี่รวมโดยประมาณ (ตัวเลขจำนวนเต็ม)
ตอบกลับเป็น JSON รูปแบบนี้เท่านั้น ห้ามมีข้อความอื่นหรือ markdown:
{"food_name": "ชื่อเมนู", "calories": 450, "note": "สมมติฐานปริมาณ/ส่วนประกอบที่ใช้คำนวณเบื้องต้น 1 บรรทัด"}`;

  try {
    const parsed = await callGemini([{ text: prompt }]);

    el.foodNameInput.value = parsed.food_name || description.slice(0, 40);
    el.foodCalInput.value = parsed.calories || '';
    if (parsed.note) {
      el.aiNoteText.textContent = `ประเมินเบื้องต้น: ${parsed.note}`;
      el.aiNoteText.classList.remove('hidden');
    }
    showStatus('ประเมินแคลอรี่เบื้องต้นเสร็จแล้ว ตรวจสอบหรือปรับแก้ตัวเลขได้ก่อนบันทึก');
    showToast('ประเมินแคลอรี่เบื้องต้นเรียบร้อย');
  } catch (error) {
    showStatus(`เกิดข้อผิดพลาด: ${error.message}`);
    showToast(error.message, 'error');
  } finally {
    el.analyzeTextBtn.disabled = false;
    el.analyzeTextBtn.textContent = 'ประเมินแคลอรี่จากข้อความ';
  }
}

function showStatus(msg) {
  el.aiStatusBox.textContent = msg;
  el.aiStatusBox.classList.remove('hidden');
}

// ==========================================
// 7. EVENT LISTENERS
// ==========================================
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.target));
});

el.headerAvatarBtn.addEventListener('click', () => switchTab('tab-settings'));

el.toggleProfileLockBtn.addEventListener('click', () => {
  if (isProfileUnlocked) {
    renderAll();
    setProfileLockState(false, true);
  } else {
    setProfileLockState(true, true);
  }
});

el.profileAvatarLabel.addEventListener('click', (e) => {
  if (!isProfileUnlocked) {
    e.preventDefault();
    showToast('กด "ปลดล็อกเพื่อแก้ไข" ก่อนเปลี่ยนรูปโปรไฟล์', 'error');
  }
});

el.avatarInput.addEventListener('change', async (e) => {
  if (!isProfileUnlocked) return;
  const file = e.target.files?.[0];
  if (!file) return;

  const dataUrl = await resizeImageToDataUrl(file, 360, 0.85);
  profile.avatar = dataUrl;
  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(profile));
  renderProfileIdentity();
  showToast('อัปเดตรูปโปรไฟล์เรียบร้อย');
});

el.removeAvatarBtn.addEventListener('click', () => {
  if (!isProfileUnlocked) return;
  profile.avatar = '';
  el.avatarInput.value = '';
  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(profile));
  renderProfileIdentity();
  showToast('ลบรูปโปรไฟล์แล้ว');
});

el.modeBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    el.modeBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    const isPhoto = btn.dataset.mode === 'photo';
    el.modePhoto.classList.toggle('active', isPhoto);
    el.modeText.classList.toggle('active', !isPhoto);
    el.aiStatusBox.classList.add('hidden');
  });
});

el.pickCameraBtn.addEventListener('click', () => {
  el.foodCameraInput.click();
});

el.pickGalleryBtn.addEventListener('click', () => {
  el.foodGalleryInput.click();
});

el.uploadArea.addEventListener('click', () => {
  el.foodGalleryInput.click();
});

el.uploadArea.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    el.foodGalleryInput.click();
  }
});

el.uploadArea.addEventListener('dragover', (e) => {
  e.preventDefault();
  el.uploadArea.classList.add('drag-over');
});

el.uploadArea.addEventListener('dragleave', () => {
  el.uploadArea.classList.remove('drag-over');
});

el.uploadArea.addEventListener('drop', async (e) => {
  e.preventDefault();
  el.uploadArea.classList.remove('drag-over');
  const file = e.dataTransfer?.files?.[0];
  await handleSelectedFoodImage(file);
});

el.foodCameraInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  await handleSelectedFoodImage(file);
});

el.foodGalleryInput.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  await handleSelectedFoodImage(file);
});

el.clearImageBtn.addEventListener('click', () => {
  currentBase64Image = null;
  el.foodCameraInput.value = '';
  el.foodGalleryInput.value = '';
  el.photoExtraNoteInput.value = '';
  el.imagePreview.classList.add('hidden');
  el.uploadPlaceholder.classList.remove('hidden');
  el.clearImageBtn.classList.add('hidden');
  el.analyzePhotoBtn.disabled = true;
  el.aiStatusBox.classList.add('hidden');
  el.aiNoteText.classList.add('hidden');
});

el.analyzePhotoBtn.addEventListener('click', analyzeFoodFromPhoto);
el.analyzeTextBtn.addEventListener('click', analyzeFoodFromText);

el.foodForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = el.foodNameInput.value.trim();
  const calories = Number(el.foodCalInput.value);
  if (!name || calories <= 0) return;

  const now = new Date();
  const timeStr = now.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

  foodLogs.push({
    id: Date.now(),
    date: getTodayString(),
    time: timeStr,
    name,
    calories
  });

  localStorage.setItem(STORAGE_KEYS.FOOD_LOGS, JSON.stringify(foodLogs));
  el.foodNameInput.value = '';
  el.foodCalInput.value = '';
  el.photoExtraNoteInput.value = '';
  el.mealTextInput.value = '';
  el.aiNoteText.classList.add('hidden');
  renderAll();
  showToast(`บันทึก "${name}" (${calories} kcal) แล้ว`);
});

el.foodList.addEventListener('click', (e) => {
  if (e.target.classList.contains('del-btn')) {
    const id = Number(e.target.dataset.id);
    foodLogs = foodLogs.filter(item => item.id !== id);
    localStorage.setItem(STORAGE_KEYS.FOOD_LOGS, JSON.stringify(foodLogs));
    renderAll();
    showToast('ลบรายการอาหารแล้ว');
  }
});

el.clearTodayBtn.addEventListener('click', () => {
  const today = getTodayString();
  foodLogs = foodLogs.filter(item => item.date !== today);
  localStorage.setItem(STORAGE_KEYS.FOOD_LOGS, JSON.stringify(foodLogs));
  renderAll();
  showToast('ล้างรายการอาหารวันนี้แล้ว');
});

el.weightForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const w = Number(el.newWeightInput.value);
  if (w < 30 || w > 250) return;

  const today = getTodayString();
  const existingIdx = weightLogs.findIndex(item => item.date === today);
  if (existingIdx >= 0) {
    weightLogs[existingIdx].weight = w;
  } else {
    weightLogs.push({ date: today, weight: w });
  }

  profile.weight = w;
  localStorage.setItem(STORAGE_KEYS.WEIGHT_LOGS, JSON.stringify(weightLogs));
  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(profile));
  el.newWeightInput.value = '';
  renderAll();
  showToast(`บันทึกน้ำหนัก ${w.toFixed(1)} กก. เรียบร้อย`);
});

el.profileForm.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!isProfileUnlocked) {
    showToast('กรุณาปลดล็อกโปรไฟล์ก่อนบันทึก', 'error');
    return;
  }

  const newWeight = Number(el.weightInput.value);
  const weightChanged = newWeight !== profile.weight;

  profile.name = el.displayNameInput.value.trim() || 'MEMBER';
  profile.height = Number(el.heightInput.value);
  profile.weight = newWeight;
  profile.age = Number(el.ageInput.value);
  profile.activity = Number(el.activitySelect.value);
  profile.goalLossKg = Number(el.goalLossInput.value);
  profile.goalDays = Number(el.goalDaysInput.value);

  if (weightChanged) {
    const today = getTodayString();
    const idx = weightLogs.findIndex(item => item.date === today);
    if (idx >= 0) weightLogs[idx].weight = newWeight;
    else weightLogs.push({ date: today, weight: newWeight });
    localStorage.setItem(STORAGE_KEYS.WEIGHT_LOGS, JSON.stringify(weightLogs));
  }

  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(profile));
  renderAll();
  setProfileLockState(false, false);
  showToast('บันทึกและล็อกข้อมูลโปรไฟล์เรียบร้อย');
});

function updateApiStatus() {
  const key = localStorage.getItem(STORAGE_KEYS.API_KEY);
  if (key) {
    el.apiStatusDot.classList.add('connected');
    el.apiKeyInput.value = key;
  } else {
    el.apiStatusDot.classList.remove('connected');
    el.apiKeyInput.value = '';
  }
}

el.openApiModalBtn.addEventListener('click', () => {
  el.apiModalBackdrop.classList.remove('hidden');
});

el.closeApiModalBtn.addEventListener('click', () => {
  el.apiModalBackdrop.classList.add('hidden');
});

el.apiModalBackdrop.addEventListener('click', (e) => {
  if (e.target === el.apiModalBackdrop) {
    el.apiModalBackdrop.classList.add('hidden');
  }
});

el.saveApiKeyBtn.addEventListener('click', () => {
  const key = el.apiKeyInput.value.trim();
  if (!key) {
    showToast('กรุณาวางรหัส API Key ก่อนบันทึก', 'error');
    return;
  }
  localStorage.setItem(STORAGE_KEYS.API_KEY, key);
  updateApiStatus();
  el.apiModalBackdrop.classList.add('hidden');
  showToast('เชื่อมต่อ Gemini API Key เรียบร้อย');
});

el.removeApiKeyBtn.addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEYS.API_KEY);
  updateApiStatus();
  showToast('ลบ API Key ออกจากเครื่องแล้ว');
});

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function syncHeaderScrollState() {
  if (!el.appHeader) return;
  el.appHeader.classList.toggle('scrolled', window.scrollY > 18);
}

window.addEventListener('scroll', syncHeaderScrollState, { passive: true });

// Initialize App
renderAll();
setProfileLockState(false, false);
syncHeaderScrollState();
dismissSplashScreen();