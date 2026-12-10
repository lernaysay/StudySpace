let completionSoundEnabled = true;
let completionAudio;
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const recoveryParams = new URLSearchParams(location.hash.slice(1));
const recoveryLink = recoveryParams.get('type') === 'recovery';
const recoveryAccess = recoveryParams.get('access_token');
const recoveryRefresh = recoveryParams.get('refresh_token');
const explicitRecovery = recoveryLink && !!recoveryAccess && !!recoveryRefresh;
const recoveryMarker = new URLSearchParams(location.search).get('reset') === '1';
const db = createClient('https://ujzctrslercjyudbgyis.supabase.co', 'sb_publishable_cEA3YnFwrJJkN23UDk3wtA_cLv-5g00', {auth: {detectSessionInUrl: !explicitRecovery}});
let busy = false;
let recoveryActive = false;
let recoveryEvent = false;
db.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY' && session) { recoveryEvent = true; }
});
function checked(result) { if (result.error) throw result.error; return result.data; }
function report(error) { console.error(error); alert('Database operation failed: ' + error.message); }
function uuid() { return crypto.randomUUID(); }

let currentUser = null;
let subjects = [];
let studySessions = [];
let plannerTasks = [], plannerReady = false, plannerBusy = false, plannerEdit = null;
let studyGoals = { daily: 180, weekly: 1260 };
function validGoal(value, max) { return Number.isInteger(value) && value >= 1 && value <= max; }

let timerInterval = null;
let timerStatus = "stopped";
let timerType = "countup";
let elapsedSeconds = 0;
let remainingSeconds = 0;
let totalDurationSeconds = 0;
let selectedSubject = "";
let sessionStartTime = null;
let runStartedAt = null;
let elapsedAtStart = 0;

const timerCircumference = 2 * Math.PI * 100;

const getElement = id => document.getElementById(id);

const authScreen = getElement("authScreen");
const appContainer = getElement("appContainer");
const loginForm = getElement("loginForm");
const registerForm = getElement("registerForm");
const authMessage = getElement("authMessage");

const loginEmail = getElement("loginEmail");
const loginPassword = getElement("loginPassword");
const registerName = getElement("registerName");
const registerEmail = getElement("registerEmail");
const registerPassword = getElement("registerPassword");

const showRegisterButton = getElement("showRegisterButton");
const showLoginButton = getElement("showLoginButton");
const logoutButton = getElement("logoutButton");

const timerPreset = getElement("timerPreset");
const customDurationGroup = getElement("customDurationGroup");
const customMinutes = getElement("customMinutes");
const customSeconds = getElement("customSeconds");
const timerSubject = getElement("timerSubject");
const timerDisplay = getElement("timerDisplay");
const timerStatusText = getElement("timerStatus");
const timerProgressRing = getElement("timerProgressRing");

const startButton = getElement("startButton");
const pauseButton = getElement("pauseButton");
const saveSessionButton = getElement("saveSessionButton");
const resetButton = getElement("resetButton");
const timerMessage = getElement("timerMessage");

const subjectForm = getElement("subjectForm");
const subjectNameInput = getElement("subjectName");
const subjectGoalInput = getElement("subjectGoal");
const subjectInitialHoursInput = getElement("subjectInitialHours");
const subjectInitialMinutesInput = getElement("subjectInitialMinutes");
const subjectInitialSecondsInput = getElement("subjectInitialSeconds");
function readInitialHours() {
    const [h,m,s] = [subjectInitialHoursInput,subjectInitialMinutesInput,subjectInitialSecondsInput].map(field => field.validity.badInput ? NaN : Number(field.value));
    if (![h,m,s].every(Number.isInteger) || h < 0 || h > 10000 || m < 0 || m > 59 || s < 0 || s > 59) throw new Error("Enter valid hours, minutes and seconds.");
    return (h * 3600 + m * 60 + s) / 3600;
}
const subjectExamDateInput = getElement("subjectExamDate");
const subjectNotesInput = getElement("subjectNotes");

const allSubjectsList = getElement("allSubjectsList");
const subjectsCount = getElement("subjectsCount");
const message = getElement("message");

function showAuthMessage(text) {
    if (authMessage) {
        authMessage.textContent = text;
    }
}

async function loadUserData(user) {
    const [a,b,c] = await Promise.all([
        db.from('subjects').select('*').eq('user_id',user.uid),
        db.from('study_sessions').select('*').eq('user_id',user.uid),
        db.from('user_settings').select('*').eq('user_id',user.uid).maybeSingle()
    ]);
    subjects = checked(a).map(x=>normalizeSubject({id:x.id,name:x.name,goalHours:x.goal_hours,initialHours:x.initial_hours,examDate:x.exam_date,notes:x.notes,color:x.color}));
    studySessions = checked(b).map(x=>({id:x.id,subjectId:x.subject_id,subjectName:x.subject_name,sessionType:x.session_type,startTime:x.started_at,endTime:x.studied_at,durationMs:x.duration_seconds*1000}));
    const tasks = await db.from('study_tasks').select('*').eq('user_id',user.uid);
    plannerReady = !tasks.error && (tasks.data.length === 0 || Object.hasOwn(tasks.data[0], 'category'));
    if (!tasks.error && tasks.data.length === 0) { const probe = await db.from('study_tasks').select('category,subject_id').limit(1); plannerReady = !probe.error; }
    plannerTasks = plannerReady ? tasks.data : [];
    const settings=checked(c);
    completionSoundEnabled = settings?.sound_enabled ?? true;
    getElement("completionSound").checked = completionSoundEnabled;
    studyGoals={daily:settings?.daily_goal ?? 180,weekly:settings?.weekly_goal ?? 1260};
    localStorage.setItem('studySpaceThemeV5',settings?.theme ?? 'dark');
    localStorage.setItem('studySpaceBackground',settings?.wallpaper === 'morning' ? 'nature':'space');
    localStorage.setItem('studySpaceMidnightWallpaperV1','1');
}
async function saveSettings() {
    if (!currentUser) return;
    checked(await db.from('user_settings').upsert({user_id:currentUser.uid,daily_goal:studyGoals.daily,weekly_goal:studyGoals.weekly,sound_enabled:completionSoundEnabled,theme:localStorage.getItem('studySpaceThemeV5') || 'dark',wallpaper:localStorage.getItem('studySpaceBackground')==='nature'?'morning':'midnight'}));
}
async function enter(user) {
    const name=user.user_metadata?.full_name || 'Student';
    checked(await db.from('profiles').upsert({id:user.id,full_name:name}));
    await showApp({uid:user.id,displayName:name,email:user.email});
}
async function showApp(user) {
    await loadUserData(user);
    currentUser = user;
    if (studySpaceInitialized) { initializeTheme(); initializeBackground(); }
    for (const key of ["daily", "weekly"]) {
        getElement(key+"GoalHours").value = Math.floor(studyGoals[key]/60);
        getElement(key+"GoalMinutes").value = studyGoals[key]%60;
    }
    setText("studyGoalsMessage", "");

    if (authScreen) authScreen.hidden = true;
    if (appContainer) appContainer.hidden = false;

    const profileName = getElement("profileName");
    const profileEmail = getElement("profileEmail");

    if (profileName) {
        profileName.textContent = user.displayName || "Student";
        getElement("profileInitial").textContent = (user.displayName || "Student").trim().charAt(0).toUpperCase() || "S";
    }

    if (profileEmail) {
        profileEmail.textContent = user.email || "";
    }

    if (loginForm) loginForm.reset();
    if (registerForm) registerForm.reset();

    showAuthMessage("");
    initializeStudySpace();
}

function showLoginScreen() {
    getElement("focusSoundAudio")?.pause();
    currentUser = null;
    plannerTasks = []; plannerReady = false;
    getElement("plannerDialog").close();
    subjects = [];
    studySessions = [];

    if (appContainer) appContainer.hidden = true;
    if (authScreen) authScreen.hidden = false;

    if (loginForm) loginForm.hidden = false;
    if (registerForm) registerForm.hidden = true;
    getElement("forgotForm").hidden = true;
    getElement("newPasswordForm").hidden = true;

    if (loginForm) loginForm.reset();
    if (registerForm) registerForm.reset();

    showAuthMessage("");
}

if (showRegisterButton) {
    showRegisterButton.addEventListener("click", () => {
        loginForm.hidden = true;
        registerForm.hidden = false;

        showAuthMessage("");
    });
}

if (showLoginButton) {
    showLoginButton.addEventListener("click", () => {
        registerForm.hidden = true;
        loginForm.hidden = false;

        showAuthMessage("");
    });
}

function recoveryView(form) {
    for (const id of ['loginForm','registerForm','forgotForm','newPasswordForm']) getElement(id).hidden = id !== form;
    authScreen.hidden = false; appContainer.hidden = true; showAuthMessage('');
}
getElement('forgotPasswordButton').addEventListener('click',()=>{
    if(busy)return; getElement('resetEmail').value=loginEmail.value; recoveryView('forgotForm'); getElement('resetEmail').focus();
});
getElement('backToLogin').addEventListener('click',()=>{if(!busy) recoveryView('loginForm');});
getElement('forgotForm').addEventListener('submit',async e=>{
    e.preventDefault(); if(busy)return; busy=true;
    try { const url=new URL('index.html', location.href); url.searchParams.set('reset','1');
        checked(await db.auth.resetPasswordForEmail(getElement('resetEmail').value.trim(),{redirectTo:url.href}));
        showAuthMessage('If an account exists for this email, check your inbox for a reset link.');
    } catch(e){showAuthMessage('Unable to send reset link. Please try again later.');} finally{busy=false;}
});
async function finishRecovery(message) {
    checked(await db.auth.signOut({scope:'local'})); recoveryActive=false;
    history.replaceState(null,'',location.pathname); getElement('newPasswordForm').reset(); showLoginScreen(); showAuthMessage(message);
}
getElement('newPasswordForm').addEventListener('submit',async e=>{
    e.preventDefault(); if(busy || !recoveryActive)return; busy=true;
    try { const password=getElement('newPassword').value;
        if(password.length<6 || password!==getElement('newPasswordConfirm').value) throw new Error('Enter matching passwords of at least 6 characters.');
        checked(await db.auth.updateUser({password})); await finishRecovery('Password updated. Sign in with your new password.');
    } catch(e){showAuthMessage(e.message);} finally{busy=false;}
});
getElement('cancelRecovery').addEventListener('click',async()=>{if(busy)return;busy=true;try{await finishRecovery('Password reset cancelled.');}catch(e){showAuthMessage(e.message);}finally{busy=false;}});
registerForm.addEventListener('submit', async event => {
    event.preventDefault(); if(busy)return; busy=true;
    try {
        const name=registerName.value.trim(), email=registerEmail.value.trim(), password=registerPassword.value;
        if(!name || password.length<6 || password!==getElement('confirmPassword').value) throw new Error('Enter your name and matching passwords of at least 6 characters.');
const data = checked(await db.auth.signUp({
    email,
    password,
    options: {
        data: { full_name: name },
        emailRedirectTo: new URL('index.html', location.href).href
    }
}));        if(data.session) await enter(data.user); else showAuthMessage('Check your email to confirm your account, then sign in.');
    } catch(e){showAuthMessage(e.message);} finally{busy=false;}
});
loginForm.addEventListener('submit', async event => {
    event.preventDefault(); if(busy)return; busy=true;
    try { const data=checked(await db.auth.signInWithPassword({email:loginEmail.value.trim(),password:loginPassword.value})); await enter(data.user); }
    catch(e){showAuthMessage(e.message);} finally{busy=false;}
});
if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
        if(busy || sessionSaving) return; 
        if (timerStatus !== "stopped" || elapsedSeconds > 0) {
            const confirmed = confirm(
                "You have an unsaved timer. Are you sure you want to log out?"
            );

            if (!confirmed) return;
        }

        try { checked(await db.auth.signOut()); } catch(e) { report(e); return; }
        clearInterval(timerInterval);
        timerInterval = null;

        timerStatus = "stopped";
        elapsedSeconds = 0;
        remainingSeconds = 0;
        totalDurationSeconds = 0;
        selectedSubject = "";
        sessionStartTime = null;
        runStartedAt = null;
        elapsedAtStart = 0;

        showLoginScreen();
    });
}

function normalizeSubject(subject) {
    return {
        ...subject,
        goalHours: Number(subject.goalHours) > 0
            ? Number(subject.goalHours)
            : 40,
        initialHours: Math.max(Number(subject.initialHours) || 0, 0),
        examDate: subject.examDate || "",
        notes: subject.notes || "",
        color: /^#[0-9a-f]{6}$/i.test(subject.color || "") ? subject.color : "#60a5fa"
    };
}

function isValidSession(session) {
    return session &&
        session.id &&
        session.endTime &&
        Number.isFinite(Number(session.durationMs)) &&
        Number(session.durationMs) > 0;
}

function setText(id, value) {
    const element = getElement(id);

    if (element) {
        element.textContent = value;
    }
}

function formatTimerTime(totalSeconds) {
    totalSeconds = Math.max(0, Math.floor(totalSeconds));

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
        return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }

    return `00:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatReadableTime(milliseconds) {
    const total = Math.floor(Math.max(0, Number(milliseconds) || 0) / 1000);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor(total % 3600 / 60);
    const seconds = total % 60;
    return [hours ? `${hours}h` : '', minutes ? `${minutes}m` : '', seconds || !total ? `${seconds}s` : ''].filter(Boolean).join(' ');
}

function getLocalDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function getSessionDate(session) {
    const date = new Date(session.endTime);
    return Number.isNaN(date.getTime()) ? null : date;
}

function getSessionDuration(session) {
    return Math.max(0, Number(session.durationMs) || 0);
}

function getSessionsForDate(date) {
    const dateKey = getLocalDateKey(date);

    return studySessions.filter(session => {
        const sessionDate = getSessionDate(session);

        return sessionDate &&
            getLocalDateKey(sessionDate) === dateKey;
    }).sort((a, b) =>
        new Date(b.endTime) - new Date(a.endTime)
    );
}


const sidebar = document.querySelector(".sidebar");
const sidebarToggle = getElement("sidebarToggle");
const mobileMenuButton = getElement("mobileMenuButton");
const sidebarOverlay = getElement("sidebarOverlay");

function isMobileView() {
    return window.innerWidth <= 900;
}

function setSidebarCollapsed(collapsed) {
    if (!sidebar) return;

    sidebar.classList.toggle("collapsed", collapsed);

    localStorage.setItem(
        "studySpaceSidebarCollapsed",
        String(collapsed)
    );

    if (sidebarToggle) {
        sidebarToggle.setAttribute("aria-expanded", String(!collapsed));
        sidebarToggle.setAttribute(
            "aria-label",
            collapsed ? "Expand sidebar" : "Collapse sidebar"
        );

        sidebarToggle.title =
            collapsed ? "Expand sidebar" : "Collapse sidebar";

        const icon = sidebarToggle.querySelector("i");

        if (icon) {
            icon.className = collapsed
                ? "fas fa-chevron-right"
                : "fas fa-chevron-left";
        }
    }
}

function openMobileSidebar() {
    if (!sidebar || !isMobileView()) return;

    sidebar.classList.add("mobile-open");

    if (sidebarOverlay) {
        sidebarOverlay.classList.add("active");
    }

    if (mobileMenuButton) {
        mobileMenuButton.setAttribute("aria-expanded", "true");
    }
}

function closeMobileSidebar() {
    if (!sidebar) return;

    sidebar.classList.remove("mobile-open");

    if (sidebarOverlay) {
        sidebarOverlay.classList.remove("active");
    }

    if (mobileMenuButton) {
        mobileMenuButton.setAttribute("aria-expanded", "false");
    }
}

function initializeSidebar() {
    if (!sidebar) return;

    const savedState =
        localStorage.getItem("studySpaceSidebarCollapsed");

    setSidebarCollapsed(savedState === "true");

    if (sidebarToggle) {
        sidebarToggle.addEventListener("click", () => {
            if (isMobileView()) {
                closeMobileSidebar();
                return;
            }

            setSidebarCollapsed(
                !sidebar.classList.contains("collapsed")
            );
        });
    }

    if (mobileMenuButton) {
        mobileMenuButton.addEventListener("click", () => {
            if (sidebar.classList.contains("mobile-open")) {
                closeMobileSidebar();
            } else {
                openMobileSidebar();
            }
        });
    }

    if (sidebarOverlay) {
        sidebarOverlay.addEventListener("click", closeMobileSidebar);
    }

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeMobileSidebar();
        }
    });

    window.addEventListener("resize", () => {
        if (!isMobileView()) {
            closeMobileSidebar();
        }
    });
}

function showPage(pageId) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.toggle("active", page.id === pageId);
    });

    document.querySelectorAll(".nav-button").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.page === pageId
        );
    });

    const names = {
        timer: "Study Timer",
        subjects: "My Subjects",
        history: "Study History",
        weekly: "Study Statistics",
        calendar: "Calendar",
        settings: "Settings"
    };

    setText("currentPageName", names[pageId] || "StudySpace");
    window.scrollTo(0, 0);

    if (pageId === "calendar") {
        displayCalendar();
    }

    if (isMobileView()) {
        closeMobileSidebar();
    }
}

document.querySelectorAll(".nav-button").forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.page);
    });
});


function getSubjectStudyTime(subjectId) {
    const subject = subjects.find(item => item.id === subjectId);

    const previousHours = subject
        ? Number(subject.initialHours) || 0
        : 0;

    const trackedTime = studySessions
        .filter(session => session.subjectId === subjectId)
        .reduce((total, session) =>
            total + getSessionDuration(session), 0
        );

    return Math.round(previousHours * 3600) * 1000 + trackedTime;
}

function getExamCountdown(examDate) {
    if (!examDate) return "No exam date set";

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const exam = new Date(`${examDate}T00:00:00`);

    if (Number.isNaN(exam.getTime())) return "Invalid exam date";

    const difference = Math.round((exam - today) / 86400000);

    if (difference < 0) return "Exam date has passed";
    if (difference === 0) return "Exam is today!";

    return `${difference} days until exam`;
}

function displaySubjects() {
    if (!timerSubject || !allSubjectsList) return;

    const previousSelection = timerSubject.value;

    timerSubject.innerHTML =
        '<option value="">Choose a subject</option>';

    subjects.forEach(subject => {
        const option = document.createElement("option");
        option.value = subject.id;
        option.textContent = subject.name;
        timerSubject.appendChild(option);
    });

    if (subjects.some(subject => subject.id === previousSelection)) {
        timerSubject.value = previousSelection;
    }

    allSubjectsList.innerHTML = "";

    if (subjects.length === 0) {

        allSubjectsList.innerHTML =
            '<p class="empty-message">No subjects added yet.</p>';
    }

    const query = getElement("subjectSearch").value.trim().toLowerCase();
    const sort = getElement("subjectSort").value;
    const visible = subjects.filter(x => x.name.toLowerCase().includes(query)).sort((a,b) => sort === "exam" ? (a.examDate || "9999").localeCompare(b.examDate || "9999") : sort === "progress" ? getSubjectStudyTime(b.id)/b.goalHours-getSubjectStudyTime(a.id)/a.goalHours : a.name.localeCompare(b.name));
    if (!visible.length && subjects.length) allSubjectsList.textContent = "No matching subjects.";
    visible.forEach(subject => {
        const studyTime = getSubjectStudyTime(subject.id);
        const goalTime = subject.goalHours * 3600000;

        const percentage = goalTime > 0
            ? Math.min(Math.round(studyTime / goalTime * 100), 100)
            : 0;

        const remainingTime = Math.max(goalTime - studyTime, 0);

        const item = document.createElement("div");
        item.className = "subject-item";
        item.style.setProperty("--subject-accent", subject.color || "#60a5fa");

        const details = document.createElement("div");
        details.className = "subject-details";
        details.style.flex = "1";

        const title = document.createElement("h4");
        title.textContent = subject.name;

        const studyInfo = document.createElement("p");
        studyInfo.textContent =
            `${formatReadableTime(studyTime)} studied / ${subject.goalHours}h goal`;

        const progress = document.createElement("div");
        progress.className = "subject-progress";

        const progressInfo = document.createElement("div");
        progressInfo.className = "subject-progress-info";

        const percentageText = document.createElement("span");
        percentageText.textContent = `${percentage}% completed`;

        const remainingText = document.createElement("span");
        remainingText.textContent = remainingTime > 0
            ? `${formatReadableTime(remainingTime)} left`
            : "Goal completed";

        progressInfo.append(percentageText, remainingText);

        const progressBar = document.createElement("div");
        progressBar.className = "subject-progress-bar";

        const progressFill = document.createElement("div");
        progressFill.className = "subject-progress-fill";
        progressFill.style.width = `${Math.min(studyTime / goalTime * 100, 100)}%`;
        progressFill.style.background = subject.color || "#60a5fa";
        progressFill.classList.toggle("is-complete", percentage >= 100);

        progressBar.appendChild(progressFill);
        progress.append(progressInfo, progressBar);

        const extra = document.createElement("div");
        extra.className = "subject-extra";

        const exam = document.createElement("p");
        exam.textContent = getExamCountdown(subject.examDate);
        extra.appendChild(exam);

        if (subject.notes) {
            const notes = document.createElement("p");
            notes.textContent = `Notes: ${subject.notes}`;
            extra.appendChild(notes);
        }

        details.append(title, studyInfo, progress, extra);

        const deleteButton = document.createElement("button");
        deleteButton.className = "delete-button";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", () => {
            deleteSubject(subject.id);
        });

        const actions = document.createElement("div");
        actions.className = "subject-actions";
        const edit = document.createElement("button");
        edit.type = "button"; edit.textContent = "Edit"; edit.className = "subject-edit";
        edit.addEventListener("click", () => openSubjectDialog(subject));
        actions.append(edit, deleteButton);
        item.append(details, actions);
        allSubjectsList.appendChild(item);


    });

    if (subjectsCount) {
        subjectsCount.textContent =
            `${subjects.length} ${subjects.length === 1 ? "subject" : "subjects"}`;
    }
}

async function addSubject(name, goalHours, initialHours, examDate, notes, color, editId) {
    const cleanName = name.trim();

    if (!cleanName) return "Please enter a subject name.";

    if (subjects.some(subject =>
        subject.id !== editId && subject.name.toLowerCase() === cleanName.toLowerCase()
    )) {
        return "This subject already exists.";
    }

    if (!Number.isFinite(goalHours) || goalHours <= 0) {
        return "Please enter a valid goal greater than 0 hours.";
    }

    if (!Number.isFinite(initialHours) || initialHours < 0) {
        return "Please enter valid previous study hours.";
    }

    if (Math.round(initialHours * 3600) > goalHours * 3600) {
        return "Hours already done cannot be greater than the goal hours.";
    }

    if (examDate && Number.isNaN(new Date(`${examDate}T00:00:00`).getTime())) {
        return "Please enter a valid exam date.";
    }

    const subject = {
        id: editId || uuid(),
        color,
        name: cleanName,
        goalHours,
        initialHours,
        examDate,
        notes: notes.trim()
    };

    try {
        const payload = {name:subject.name,goal_hours:goalHours,initial_hours:initialHours,exam_date:examDate||null,notes:subject.notes,color};
        if (editId) {
            const rows = checked(await db.from('subjects').update(payload).eq('id',editId).eq('user_id',currentUser.uid).select('id'));
            if (!rows.length) return "Subject could not be updated.";
            subjects = subjects.map(x => x.id === editId ? subject : x);
        } else {
            checked(await db.from('subjects').insert({...payload,id:subject.id,user_id:currentUser.uid}));
            subjects.push(subject);
        }
    } catch(e){return e.message;}

    displaySubjects();
    displayDashboard();
    displayWeeklySummary();

    return "";
}

let editingSubjectId = null;
const subjectDialog = getElement("subjectDialog");
function openSubjectDialog(subject = null) {
    if (busy) return;
    editingSubjectId = subject?.id || null;
    subjectForm.reset();
    subjectNameInput.value = subject?.name || "";
    subjectGoalInput.value = subject?.goalHours ?? 40;
    const previousSeconds = Math.round((subject?.initialHours ?? 0) * 3600);
    subjectInitialHoursInput.value = Math.floor(previousSeconds / 3600);
    subjectInitialMinutesInput.value = Math.floor(previousSeconds % 3600 / 60);
    subjectInitialSecondsInput.value = previousSeconds % 60;
    subjectExamDateInput.value = subject?.examDate || "";
    subjectNotesInput.value = subject?.notes || "";
    getElement("subjectColor").value = subject?.color || "#60a5fa";
    getElement("subjectDialogTitle").textContent = subject ? "Edit subject" : "Add a new subject";
    getElement("subjectSubmit").textContent = subject ? "Save changes" : "Add subject";
    message.textContent = "";
    if (!subjectDialog.open) subjectDialog.showModal();
    subjectNameInput.focus();
}
getElement("openSubject").addEventListener("click", () => openSubjectDialog());
getElement("closeSubject").addEventListener("click", () => { if (!busy) subjectDialog.close(); });
subjectDialog.addEventListener("cancel", e => { if (busy) e.preventDefault(); });
getElement("subjectSearch").addEventListener("input", displaySubjects);
getElement("subjectSort").addEventListener("change", displaySubjects);
subjectForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    const submit = getElement("subjectSubmit"); submit.disabled = true;
    try {
        const result = await addSubject(subjectNameInput.value, Number(subjectGoalInput.value), readInitialHours(), subjectExamDateInput.value, subjectNotesInput.value, getElement("subjectColor").value, editingSubjectId);
        message.textContent = result;
        if (!result) subjectDialog.close();
    } catch(e) { message.textContent = e.message || "Could not save subject."; }
    finally { busy = false; submit.disabled = false; }
});

async function deleteSubject(subjectId) {
    if (selectedSubject === subjectId && timerStatus !== "stopped") {
        alert("Save or reset the current session before deleting this subject.");
        return;
    }

    if (!confirm("Are you sure you want to delete this subject?")) return;

    try { checked(await db.from('subjects').delete().eq('id',subjectId).eq('user_id',currentUser.uid)); } catch(e){report(e);return;}
    subjects = subjects.filter(subject => subject.id !== subjectId);
    studySessions.forEach(x=>{if(x.subjectId===subjectId)x.subjectId=null;});
    plannerTasks.forEach(x=>{if(x.subject_id===subjectId)x.subject_id=null;});

    displaySubjects();
    displayDashboard();
    displayWeeklySummary();
    displayCalendar();
}


function getSelectedDuration() {
    if (!timerPreset) return null;

    if (timerPreset.value === "countup") return null;

    if (timerPreset.value === "custom") {
        const minutes = Number(customMinutes.value);

        const seconds = Number(customSeconds.value);
        if (customMinutes.validity.badInput || customSeconds.validity.badInput || !Number.isInteger(minutes) || !Number.isInteger(seconds) || minutes < 0 || minutes > 600 || seconds < 0 || seconds > 59 || minutes * 60 + seconds < 1 || minutes * 60 + seconds > 36000) {
            return false;
        }

        return minutes * 60 + seconds;
    }

    const duration = Number(timerPreset.value);

    if (!Number.isFinite(duration) || duration <= 0) {
        return false;
    }

    return duration * 60;
}

function updateTimerSettings() {
    if (!timerPreset || !timerDisplay) return;

    if (timerStatus !== "stopped" || elapsedSeconds > 0) return;

    timerType = timerPreset.value;

    if (customDurationGroup) {
        customDurationGroup.hidden = timerType !== "custom";
    }

    const duration = getSelectedDuration();

    if (duration === false) {
        if (timerMessage) {
            timerMessage.textContent =
                "Enter a duration from 1 second to 600 minutes.";
        }
        return;
    }

    remainingSeconds = duration || 0;
    totalDurationSeconds = duration || 0;

    updateTimerDisplay();

    if (timerMessage) {
        timerMessage.textContent = timerType === "countup"
            ? "Count up is ready. Study for as long as you need."
            : `Your ${formatReadableTime(duration * 1000)} timer is ready.`;
    }
}

if (timerPreset) {
    timerPreset.addEventListener("change", updateTimerSettings);
}
const focusPresets = document.querySelector('.focus-presets');
if (focusPresets && timerPreset) {
    focusPresets.hidden = false;
    timerPreset.classList.add('focus-preset-enhanced');
    focusPresets.querySelectorAll('button').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.focusPreset === timerPreset.value));
        button.addEventListener('click', () => {
            if (button.disabled || timerPreset.disabled) return;
            timerPreset.value = button.dataset.focusPreset;
            timerPreset.dispatchEvent(new Event('change'));
            focusPresets.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
        });
    });
}


if (customMinutes) {
    customMinutes.addEventListener("input", updateTimerSettings);
    customSeconds.addEventListener("input", updateTimerSettings);
    for (const field of [customMinutes, customSeconds, subjectInitialHoursInput, subjectInitialMinutesInput, subjectInitialSecondsInput, ...["dailyGoalHours", "dailyGoalMinutes", "weeklyGoalHours", "weeklyGoalMinutes"].map(getElement)]) {
        field.addEventListener("blur", () => {
            if (field.validity.valid) field.value = String(Number(field.value));
        });
    }
}

function updateTimerRing() {
    if (!timerProgressRing) return;

    let progress = 1;

    if (timerType !== "countup" && totalDurationSeconds > 0) {
        progress = remainingSeconds / totalDurationSeconds;
    }

    progress = Math.max(0, Math.min(progress, 1));

    timerProgressRing.style.strokeDasharray = timerCircumference;
    timerProgressRing.style.strokeDashoffset =
        timerCircumference * (1 - progress);
}

function updateTimerDisplay() {
    if (!timerDisplay) return;

    const shownSeconds = timerType === "countup"
        ? elapsedSeconds
        : remainingSeconds;

    timerDisplay.textContent = formatTimerTime(shownSeconds);

    if (timerStatusText) {
        if (timerStatus === "running") {
            timerStatusText.textContent = "TIME TO FOCUS";
        } else if (timerStatus === "paused") {
            timerStatusText.textContent = "TIMER PAUSED";
        } else if (timerStatus === "finished") {
            timerStatusText.textContent = "TIME COMPLETED";
        } else {
            timerStatusText.textContent = timerType === "countup"
                ? "COUNT UP"
                : "READY TO FOCUS";
        }
    }

    updateTimerRing();

    if (startButton) {
        startButton.disabled =
            timerStatus === "running" || timerStatus === "finished";
    }

    if (pauseButton) {
        pauseButton.disabled = timerStatus !== "running";
    }

    if (saveSessionButton) {
        saveSessionButton.disabled =
            elapsedSeconds <= 0 || !selectedSubject;
    }

    if (resetButton) {
        resetButton.disabled =
            timerStatus === "stopped" && elapsedSeconds === 0;
    }

    if (timerPreset) {
        timerPreset.disabled =
            timerStatus === "running" || timerStatus === "paused";
    }

    document.querySelectorAll('[data-focus-preset]').forEach(button => {
        button.disabled = timerPreset.disabled || timerStatus !== "stopped" || elapsedSeconds > 0;
        button.setAttribute('aria-pressed', String(button.dataset.focusPreset === timerPreset.value));
    });
    if (startButton) startButton.textContent = timerStatus === "paused" ? "Resume focus" : "Start focus";

    if (customMinutes) {
        customSeconds.disabled = customMinutes.disabled =
            timerStatus === "running" || timerStatus === "paused";
    }

    if (timerSubject) {
        timerSubject.disabled =
            timerStatus === "running" || timerStatus === "paused";
    }
}

function updateRunningTimer() {
    if (timerStatus !== "running" || runStartedAt === null) return;

    const currentRunSeconds = Math.floor(
        (Date.now() - runStartedAt) / 1000
    );

    elapsedSeconds = elapsedAtStart + currentRunSeconds;

    if (timerType !== "countup") {
        remainingSeconds = Math.max(
            totalDurationSeconds - elapsedSeconds,
            0
        );

        if (remainingSeconds <= 0) {
            remainingSeconds = 0;
            elapsedSeconds = totalDurationSeconds;
            clearInterval(timerInterval);
            timerInterval = null;
            runStartedAt = null;
            timerStatus = "finished";

            playCompletionSound();
            saveCurrentSession(true);
            updateTimerDisplay();
            return;
        }
    }

    updateTimerDisplay();
}

function startTimer() {
    if (timerStatus === "running" || timerStatus === "finished") return;

    if (!selectedSubject && timerSubject) {
        selectedSubject = timerSubject.value;
    }

    if (!selectedSubject) {
        if (timerMessage) {
            timerMessage.textContent =
                "Please select a subject before starting.";
        }

        if (timerSubject) timerSubject.focus();
        return;
    }

    if (!subjects.some(subject => subject.id === selectedSubject)) {
        if (timerMessage) {
            timerMessage.textContent =
                "This subject is no longer available. Please choose another subject.";
        }
        return;
    }

    const duration = getSelectedDuration();

    if (duration === false) {
        if (timerMessage) {
            timerMessage.textContent =
                "Enter a duration from 1 second to 600 minutes.";
        }
        return;
    }

    if (timerStatus === "stopped" && elapsedSeconds === 0) {
        timerType = timerPreset.value;
        remainingSeconds = duration || 0;
        totalDurationSeconds = duration || 0;
        sessionStartTime = new Date();
    }

    if (completionSoundEnabled) prepareCompletionAudio();
    timerStatus = "running";
    elapsedAtStart = elapsedSeconds;
    runStartedAt = Date.now();

    if (timerMessage) {
        timerMessage.textContent =
            "Your study session is in progress. Keep going!";
    }

    updateTimerDisplay();

    clearInterval(timerInterval);
    timerInterval = setInterval(updateRunningTimer, 250);
}

function pauseTimer() {
    if (timerStatus !== "running") return;

    updateRunningTimer();

    if (timerStatus !== "running") return;

    clearInterval(timerInterval);
    timerInterval = null;
    runStartedAt = null;
    timerStatus = "paused";

    if (timerMessage) {
        timerMessage.textContent =
            "Timer paused. You can continue whenever you're ready.";
    }

    updateTimerDisplay();
}

let sessionSaving=false;
async function saveCurrentSession(automatic = false) {
    if(sessionSaving)return;
    if (timerStatus === "running") {
        updateRunningTimer();
        if (timerStatus !== "running") return;
    }

    if (!selectedSubject || elapsedSeconds <= 0) {
        if (timerMessage) {
            timerMessage.textContent =
                "Start studying before saving a session.";
        }
        return;
    }

    const subject = subjects.find(item =>
        item.id === selectedSubject
    );

    if (!subject) {
        if (timerMessage) {
            timerMessage.textContent =
                "This subject is no longer available. Please select another subject.";
        }
        return;
    }

    const endTime = new Date();

    const startTime = sessionStartTime ||
        new Date(endTime.getTime() - elapsedSeconds * 1000);

    const session = {
        id: uuid(),
        subjectId: subject.id,
        subjectName: subject.name,
        sessionType: timerType,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        durationMs: elapsedSeconds * 1000
    };

    sessionSaving=true;
    try { checked(await db.from('study_sessions').insert({id:session.id,user_id:currentUser.uid,subject_id:subject.id,subject_name:subject.name,started_at:session.startTime,studied_at:session.endTime,duration_seconds:elapsedSeconds,session_type:timerType})); }
    catch(e){setText('timerMessage','Could not save: '+e.message);return;} finally{sessionSaving=false;}
    studySessions.push(session);

    clearInterval(timerInterval);
    timerInterval = null;

    timerStatus = "stopped";
    elapsedSeconds = 0;
    remainingSeconds = 0;
    totalDurationSeconds = 0;
    selectedSubject = "";
    sessionStartTime = null;
    runStartedAt = null;
    elapsedAtStart = 0;

    if (timerSubject) timerSubject.value = "";

    const duration = getSelectedDuration();

    if (timerType !== "countup" && duration && duration !== false) {
        remainingSeconds = duration;
        totalDurationSeconds = duration;
    }

    updateTimerDisplay();

    if (timerMessage) {
        timerMessage.textContent =
            automatic === true
                ? "Time completed! Your study session was saved automatically."
                : "Your study session has been saved successfully.";
    }

    refreshAllDisplays();
}

function resetTimer() {
    clearInterval(timerInterval);
    timerInterval = null;

    timerStatus = "stopped";
    elapsedSeconds = 0;
    selectedSubject = "";
    sessionStartTime = null;
    runStartedAt = null;
    elapsedAtStart = 0;

    if (timerSubject) timerSubject.value = "";

    const duration = getSelectedDuration();

    remainingSeconds = duration && duration !== false ? duration : 0;
    totalDurationSeconds = duration && duration !== false ? duration : 0;

    if (timerMessage) {
        timerMessage.textContent =
            "Timer reset. Your unsaved time was not added to your history.";
    }

    updateTimerDisplay();
}

if (startButton) {
    startButton.addEventListener("click", startTimer);
}

if (pauseButton) {
    pauseButton.addEventListener("click", pauseTimer);
}

if (saveSessionButton) {
    saveSessionButton.addEventListener("click", () => saveCurrentSession());
}

if (resetButton) {
    resetButton.addEventListener("click", resetTimer);
}

if (timerSubject) {
    timerSubject.addEventListener("change", () => {
        selectedSubject = timerSubject.value;
        updateTimerDisplay();
    });
}

function getWeekStart(date = new Date()) {
    const start = new Date(date);
    const day = (start.getDay() + 6) % 7;

    start.setDate(start.getDate() - day);
    start.setHours(0, 0, 0, 0);

    return start;
}

function getWeeklySessions() {
    const startOfWeek = getWeekStart();
    const endOfWeek = new Date(startOfWeek);

    endOfWeek.setDate(startOfWeek.getDate() + 7);

    return studySessions.filter(session => {
        const date = getSessionDate(session);
        return date && date >= startOfWeek && date < endOfWeek;
    });
}

function getCurrentStreak() {
    const uniqueDates = [
        ...new Set(
            studySessions
                .map(session => getSessionDate(session))
                .filter(Boolean)
                .map(date => getLocalDateKey(date))
        )
    ];

    if (uniqueDates.length === 0) return 0;

    const dates = uniqueDates
        .map(key => {
            const [year, month, day] = key.split("-").map(Number);
            return new Date(year, month - 1, day);
        })
        .sort((a, b) => b - a);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (
        dates[0].getTime() !== today.getTime() &&
        dates[0].getTime() !== yesterday.getTime()
    ) {
        return 0;
    }

    let streak = 1;
    let previous = dates[0];

    for (let index = 1; index < dates.length; index++) {
        const expectedDate = new Date(previous);
        expectedDate.setDate(expectedDate.getDate() - 1);

        if (dates[index].getTime() === expectedDate.getTime()) {
            streak++;
            previous = dates[index];
        } else {
            break;
        }
    }

    return streak;
}

function displayDashboard() {
    const todaySessions = getSessionsForDate(new Date());

    const todayTotal = todaySessions.reduce(
        (sum, session) => sum + getSessionDuration(session),
        0
    );

    setText("todayFocus", formatReadableTime(todayTotal));
    setText("completedSessions", todaySessions.length);

    const streak = getCurrentStreak();

    setText(
        "currentStreak",
        `${streak} ${streak === 1 ? "day" : "days"}`
    );

    const weeklyTotal = getWeeklySessions().reduce(
        (sum, session) => sum + getSessionDuration(session),
        0
    );

    setText("weeklyFocusStat", formatReadableTime(weeklyTotal));

    const dailyGoal = studyGoals.daily * 60000;
    setText("dailyGoalTarget", `/ ${formatReadableTime(dailyGoal)}`);

    const percentage = Math.min(
        Math.floor(todayTotal / dailyGoal * 100),
        100
    );

    setText("goalStudyTime", formatReadableTime(todayTotal));
    setText("goalPercentage", `${percentage}%`);

    const progressBar = getElement("goalProgressBar");

    if (progressBar) {
        progressBar.style.width = `${Math.min(100, todayTotal / dailyGoal * 100)}%`;
        progressBar.classList.toggle("is-complete", todayTotal >= dailyGoal);
    }

    const description = document.querySelector(".goal-description");

    if (description) {
        description.textContent = todayTotal >= dailyGoal
            ? "Excellent! You have reached today's study goal."
            : `Just ${formatReadableTime(dailyGoal - todayTotal)} more. Keep going!`;
    }
}

function displayStudyHistory() {
    const total = studySessions.reduce(
        (sum, session) => sum + getSessionDuration(session),
        0
    );

    setText("totalStudyTime", formatReadableTime(total));
    setText("historySessionCount", studySessions.length);

    const list = getElement("studyHistoryList");
    if (!list) return;

    const openDates = new Set([...list.querySelectorAll("details[open]")].map(el => el.dataset.date));
    list.innerHTML = "";

    const query = (getElement("historySearch")?.value || "").trim().toLowerCase();
    const range = getElement("historyRange")?.value || "all";
    const now = new Date();
    const sorted = studySessions.filter(session => {
        const date = getSessionDate(session);
        const matches = (session.subjectName || "Unknown subject").toLowerCase().includes(query);
        return matches && (range === "all" || (date && (range === "today" ? getLocalDateKey(date) === getLocalDateKey(now) : range === "week" ? date >= getWeekStart(now) && date <= now : date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear())));
    }).sort(
        (a, b) => new Date(b.endTime) - new Date(a.endTime)
    );

    setText("historyResultCount", `${sorted.length} of ${studySessions.length} sessions`);
    if (sorted.length === 0) {
        list.innerHTML =
            (query || range !== "all") ? '<p class="empty-message">No matching sessions.</p>' : '<p class="empty-message">Your saved sessions will appear here.</p>';
        return;
    }

    const groups = new Map();
    sorted.forEach(session => {
        const date = getSessionDate(session);
        const key = date ? getLocalDateKey(date) : "unknown";
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(session);
    });
    for (const [key, sessions] of groups) {
        const group = document.createElement("details");
        group.className = "history-day";
        group.dataset.date = key;
        group.open = openDates.has(key) || Boolean(query) || (openDates.size === 0 && key === groups.keys().next().value);
        const summary = document.createElement("summary");
        const heading = document.createElement("div");
        const name = document.createElement("strong");
        name.textContent = getSessionDate(sessions[0])?.toLocaleDateString(undefined, {weekday:"long", month:"long", day:"numeric", year:"numeric"}) || "Unknown date";
        const count = document.createElement("small");
        count.textContent = `${sessions.length} saved session${sessions.length === 1 ? "" : "s"}`;
        heading.append(name, count);
        const total = document.createElement("strong");
        total.className = "history-day-total";
        total.textContent = formatReadableTime(sessions.reduce((sum, session) => sum + getSessionDuration(session), 0));
        summary.append(heading, total);
        group.append(summary);
        const entries = document.createElement("div");
        entries.className = "history-day-entries";
        group.append(entries);
        list.append(group);
        sessions.forEach(session => {
        const item = document.createElement("div");
        item.className = "history-item";
        const color = subjects.find(s => s.id === session.subjectId)?.color;
        item.style.setProperty("--history-accent", /^#[0-9a-f]{6}$/i.test(color || "") ? color : "#60a5fa");

        const details = document.createElement("div");

        const title = document.createElement("h4");
        title.textContent = session.subjectName || "Unknown subject";

        const date = document.createElement("p");
        const sessionDate = getSessionDate(session);

        const start = session.startTime ? new Date(session.startTime) : null;
        date.textContent = sessionDate
            ? `${start && !Number.isNaN(start.getTime()) ? start.toLocaleTimeString() + " – " : ""}${sessionDate.toLocaleTimeString()}`
            : "Unknown date";

        const mode = document.createElement("small");
        mode.className = "history-mode";
        const type = String(session.sessionType || "");
        mode.textContent = type === "countup" ? "Stopwatch" : type === "custom" ? "Custom countdown" : /^\d+$/.test(type) ? `${type} min countdown` : type === "countdown" ? "Countdown" : "Study session";
        details.append(title, date, mode);

        const actions = document.createElement("div");
        actions.className = "history-actions";

        const duration = document.createElement("span");
        duration.textContent =
            formatReadableTime(getSessionDuration(session));

        const deleteButton = document.createElement("button");
        deleteButton.className = "session-delete-button";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", () => {
            deleteStudySession(session.id);
        });

        actions.append(duration, deleteButton);
        item.append(details, actions);
        entries.appendChild(item);
    });
    }
}

async function deleteStudySession(sessionId) {
    if (!confirm(
        "Are you sure you want to delete this study session? This action cannot be undone."
    )) return;

    try { checked(await db.from('study_sessions').delete().eq('id',sessionId).eq('user_id',currentUser.uid)); } catch(e){report(e);return;}
    studySessions = studySessions.filter(session => session.id !== sessionId);
    refreshAllDisplays();
}

function displayWeeklySummary() {
    const weeklySessions = getWeeklySessions();

    const total = weeklySessions.reduce(
        (sum, session) => sum + getSessionDuration(session),
        0
    );

    setText("weeklySessionCount", weeklySessions.length);
    setText("weeklyAverageTime", formatReadableTime(total / 7));

    const weeklyGoal = studyGoals.weekly * 60000;
    setText("weeklyGoalTarget", `/ ${formatReadableTime(weeklyGoal)}`);
    setText("weeklyGoalSubtitle", `Your weekly target is ${formatReadableTime(weeklyGoal)} of focused study.`);
    const goalPercentage = Math.min(100, Math.floor(total / weeklyGoal * 100));

    setText("weeklyGoalTime", formatReadableTime(total));
    setText("weeklyGoalPercentage", `${goalPercentage}%`);

    const progressBar = getElement("weeklyGoalProgressBar");

    if (progressBar) {
        progressBar.style.width =
            `${Math.min(total / weeklyGoal * 100, 100)}%`;
        progressBar.classList.toggle("is-complete", total >= weeklyGoal);
    }

    const goalDescription = getElement("weeklyGoalDescription");

    if (goalDescription) {
        goalDescription.textContent = total >= weeklyGoal
            ? "Excellent! You have reached your weekly study goal."
            : `${formatReadableTime(weeklyGoal - total)} more to reach your weekly goal. Keep going!`;
    }

    const days = [
        "Monday", "Tuesday", "Wednesday",
        "Thursday", "Friday", "Saturday", "Sunday"
    ];

    const dailyTotals = [0, 0, 0, 0, 0, 0, 0];

    weeklySessions.forEach(session => {
        const date = getSessionDate(session);
        if (!date) return;

        dailyTotals[(date.getDay() + 6) % 7] +=
            getSessionDuration(session);
    });

    const bestDayTotal = Math.max(...dailyTotals);
    const bestDayIndex = dailyTotals.indexOf(bestDayTotal);

    if (bestDayTotal > 0) {
        setText("weeklyBestDay", days[bestDayIndex]);
        setText(
            "weeklyBestDayTime",
            `${formatReadableTime(bestDayTotal)} studied`
        );
    } else {
        setText("weeklyBestDay", "-");
        setText("weeklyBestDayTime", "No study time yet");
    }

    displayWeeklySubjects(weeklySessions, total);
    displayWeeklyChart(weeklySessions);
}

function displayWeeklySubjects(weeklySessions, total) {
    const list = getElement("weeklySubjectList");
    if (!list) return;

    list.innerHTML = "";

    if (weeklySessions.length === 0) {
        list.innerHTML =
            '<p class="empty-message">Your weekly subject summary will appear here.</p>';
        return;
    }

    const subjectTotals = Object.create(null);

    weeklySessions.forEach(session => {
        const name = session.subjectName || "Unknown subject";

        subjectTotals[name] =
            (subjectTotals[name] || 0) + getSessionDuration(session);
    });

    Object.entries(subjectTotals)
        .sort((a, b) => b[1] - a[1])
        .forEach(([name, duration], index) => {
            const percentage = total > 0
                ? Math.round(duration / total * 100)
                : 0;

            const item = document.createElement("div");
            item.className = "weekly-subject-item";

            const details = document.createElement("div");
            details.className = "weekly-subject-details";

            const subjectName = document.createElement("strong");
            subjectName.textContent = name;

            const subjectTime = document.createElement("span");
            subjectTime.textContent =
                `${formatReadableTime(duration)} (${percentage}%)`;

            details.append(subjectName, subjectTime);

            const progressBar = document.createElement("div");
            progressBar.className = "subject-progress-bar";

            const progressFill = document.createElement("div");
            progressFill.className = "subject-progress-fill";
            progressFill.style.width = `${percentage}%`;
            progressFill.dataset.accent = String(index % 5);
            const subject = subjects.find(s => s.name === name);
            if (subject) progressFill.style.background = subject.color;

            progressBar.appendChild(progressFill);
            item.append(details, progressBar);
            list.appendChild(item);
        });
}

function displayWeeklyChart(weeklySessions) {
    const charts = [
        getElement("weeklyFullChart")
    ];

    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const totals = [0, 0, 0, 0, 0, 0, 0];

    weeklySessions.forEach(session => {
        const date = getSessionDate(session);
        if (!date) return;

        totals[(date.getDay() + 6) % 7] +=
            getSessionDuration(session);
    });

    const maximum = Math.max(...totals, 1);

    charts.forEach(chart => {
        if (!chart) return;

        chart.innerHTML = "";

        days.forEach((day, index) => {
            const column = document.createElement("div");
            column.className = "chart-column";

            const value = document.createElement("small");
            value.className = "weekly-chart-value";
            value.textContent = formatReadableTime(totals[index]);

            const bar = document.createElement("div");
            bar.className = "chart-bar";
            bar.style.height =
                `${Math.max(totals[index] / maximum * 100, 3)}%`;

            if (totals[index] > 0) bar.classList.add("active");

            bar.title = `${day}: ${formatReadableTime(totals[index])}`;

            const label = document.createElement("span");
            label.textContent = day;

            column.append(value, bar, label);
            chart.appendChild(column);
        });
    });
}


let calendarDate = new Date();
let selectedCalendarDate = new Date();

function getMonthlySessions(year, month) {
    return studySessions.filter(session => {
        const date = getSessionDate(session);

        return date &&
            date.getFullYear() === year &&
            date.getMonth() === month;
    });
}

function getDailyStudyTotal(date) {
    return getSessionsForDate(date).reduce(
        (total, session) => total + getSessionDuration(session),
        0
    );
}

function displayCalendar() {
    const calendarDays = getElement("calendarDays");
    if (!calendarDays) return;

    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const startingDay = (firstDay.getDay() + 6) % 7;
    const daysInMonth = lastDay.getDate();

    const monthlySessions = getMonthlySessions(year, month);

    const monthlyTotal = monthlySessions.reduce(
        (total, session) => total + getSessionDuration(session),
        0
    );

    const activeDays = new Set(
        monthlySessions
            .map(session => getSessionDate(session))
            .filter(Boolean)
            .map(date => getLocalDateKey(date))
    );

    const activeDayCount = activeDays.size;

    setText(
        "calendarMonthTitle",
        calendarDate.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric"
        })
    );

    setText("calendarMonthlyTime", formatReadableTime(monthlyTotal));
    setText("calendarMonthlySessions", monthlySessions.length);
    setText("calendarExamCount", plannerEvents().filter(x=>x.type==='exam' && !x.completed && x.date>=getLocalDateKey(new Date())).length);
    setText("calendarTaskCount", plannerReady ? plannerTasks.filter(x=>!x.completed && x.category!=='exam').length : "—");

    setText(
        "calendarDailyAverage",
        activeDayCount > 0
            ? formatReadableTime(monthlyTotal / activeDayCount)
            : "0m"
    );

    calendarDays.innerHTML = "";

    for (let index = 0; index < startingDay; index++) {
        const emptyDay = document.createElement("div");
        emptyDay.className = "calendar-day empty-day";
        calendarDays.appendChild(emptyDay);
    }

    const todayKey = getLocalDateKey(new Date());
    const selectedKey = getLocalDateKey(selectedCalendarDate);

    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month, day);
        const dateKey = getLocalDateKey(date);

        const dailySessions = getSessionsForDate(date);

        const dailyTotal = dailySessions.reduce(
            (total, session) => total + getSessionDuration(session),
            0
        );

        const dayElement = document.createElement("button");
        dayElement.type = "button";
        dayElement.className = "calendar-day";

        let level = 0;

        if (dailyTotal > 0) {
            if (dailyTotal < 3600000) {
                level = 1;
            } else if (dailyTotal < 10800000) {
                level = 2;
            } else {
                level = 3;
            }
        }

        dayElement.classList.add(`level-${level}`);

        if (dateKey === todayKey) dayElement.classList.add("today");
        if (dateKey === selectedKey) dayElement.classList.add("selected");

        const dayNumber = document.createElement("span");
        dayNumber.textContent = day;
        dayElement.appendChild(dayNumber);

        if (dailyTotal > 0) {
            const activity = document.createElement("small");
            activity.textContent = formatReadableTime(dailyTotal);
            dayElement.appendChild(activity);
        }

        const events = plannerEvents().filter(x=>x.date===dateKey);
        if(events.length){ const dots=document.createElement('span'); dots.className='planner-dots'; for(const type of new Set(events.map(x=>x.type))){const dot=document.createElement('i');dot.className='planner-dot '+type;dots.append(dot);} dayElement.append(dots); }
        dayElement.title = `${date.toDateString()} - ${formatReadableTime(dailyTotal)} - ${events.length} events`;
        dayElement.setAttribute('aria-label',dayElement.title);

        dayElement.addEventListener("click", () => {
            selectedCalendarDate = new Date(date);
            displayCalendar();
            displaySelectedCalendarDay();
        });

        calendarDays.appendChild(dayElement);
    }

    displaySelectedCalendarDay();
    renderPlanner();
}

function displaySelectedCalendarDay() {
    const date = selectedCalendarDate;
    const sessions = getSessionsForDate(date);

    const total = sessions.reduce(
        (sum, session) => sum + getSessionDuration(session),
        0
    );

    setText(
        "selectedCalendarDate",
        date.toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric"
        })
    );

    setText("selectedDayStudyTime", formatReadableTime(total));
    setText("selectedDaySessionCount", sessions.length);

    const list = getElement("selectedDaySessions");
    if (!list) return;

    list.innerHTML = "";

    if (sessions.length === 0) {
        list.innerHTML =
            '<p class="empty-message">No study sessions recorded for this day.</p>';
        return;
    }

    sessions.forEach(session => {
        const item = document.createElement("div");
        item.className = "selected-day-activity";

        const details = document.createElement("div");

        const subject = document.createElement("strong");
        subject.textContent = session.subjectName || "Unknown subject";

        const time = document.createElement("p");

        const start = session.startTime
            ? new Date(session.startTime)
            : null;

        const end = new Date(session.endTime);

        time.textContent = start && !Number.isNaN(start.getTime())
            ? `${start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} - ${end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
            : end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

        const duration = document.createElement("span");
        duration.textContent =
            formatReadableTime(getSessionDuration(session));

        details.append(subject, time);
        item.append(details, duration);
        list.appendChild(item);
    });
}

function plannerEvents(){
    const saved = plannerTasks.map(x=>({id:x.id,title:x.title,date:x.due_date,type:x.category,completed:x.completed,subjectId:x.subject_id,notes:x.description,source:'planner'}));
    const linked = subjects.filter(x=>x.examDate && !saved.some(e=>e.type==='exam' && e.subjectId===x.id && e.date===x.examDate)).map(x=>({id:x.id,title:x.name+' exam',date:x.examDate,type:'exam',source:'subject'}));
    return [...linked,...saved].filter(x=>x.date).sort((a,b)=>a.date.localeCompare(b.date));
}
function plannerRow(e){
    const row=document.createElement('div');row.className='planner-row';
    const info=document.createElement('div');const title=document.createElement('strong');title.textContent=e.title;
    if(e.completed)title.style.textDecoration='line-through';
    const meta=document.createElement('small');meta.textContent=e.date+' · '+({exam:'Exam',assignment:'Assignment',task:'Study task'}[e.type]||'Task')+(e.completed?' · Completed':'');info.append(title,meta);
    if(e.type==='exam'&&!e.completed){const countdown=document.createElement('small');countdown.className='exam-countdown';countdown.textContent=getExamCountdown(e.date);info.append(countdown);}
    if(e.notes){const notes=document.createElement('small');notes.textContent=e.notes;info.append(notes);}
    row.style.setProperty('--event-color',({exam:'#ffb347',assignment:'#60a5fa',task:'#a78bfa'})[e.type]||'#a78bfa');row.append(info);
    const actions=document.createElement('div');actions.className='planner-actions';
    const buttons=e.source==='subject'?[['Edit subject',()=>{const subject=subjects.find(x=>x.id===e.id);if(!subject||busy)return;showPage('subjects');openSubjectDialog(subject);}]]:[[e.completed?'Undo':'Done',()=>mutatePlanner(e.id,{completed:!e.completed})],['Edit',()=>openPlanner(e.id)],['Delete',()=>{if(confirm('Delete this event?'))mutatePlanner(e.id,null);}]];
    for(const [label,fn] of buttons){const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=plannerBusy;b.onclick=fn;actions.append(b);}row.append(actions);return row;
}
function renderPlanner(){
    const today=getLocalDateKey(new Date());const events=plannerEvents();
    for(const [id,items] of [['dayPlanner',events.filter(x=>x.date===getLocalDateKey(selectedCalendarDate))],['upcomingExams',events.filter(x=>x.type==='exam'&&!x.completed&&x.date>=today)],['upcomingPlanner',events.filter(x=>x.type!=='exam'&&!x.completed)]]){
        const el=getElement(id);el.replaceChildren();if(!items.length){const msg=document.createElement('p');msg.className='empty-message';msg.textContent=id==='upcomingExams'?'No upcoming exams.':'No events to show.';el.append(msg);}else items.forEach(x=>el.append(plannerRow(x)));
    }
    setText('plannerStatus',plannerReady?'':'Event storage unavailable. Run calendar-upgrade.sql and sign in again. Exam dates still work.');getElement('addDayTask').disabled=!plannerReady||plannerBusy;
}
function plannerType(){return getElement('plannerForm').querySelector('input[name="plannerType"]:checked').value;}
function updatePlannerType(){const exam=plannerType()==='exam';setText('plannerNameLabel',exam?'Exam name':'Title');setText('plannerDateLabel',exam?'Exam date':'Due date');setText('plannerSubmit',plannerEdit?'Save changes':exam?'Add exam':'Save event');getElement('plannerName').placeholder=exam?'e.g. Mathematics final exam':'e.g. Review chapter 3';}
function openPlanner(id=null){if(!plannerReady||plannerBusy)return;plannerEdit=id;const task=plannerTasks.find(x=>x.id===id);setText('plannerTitle',task?'Edit event':'Add event');getElement('plannerName').value=task?.title||'';for(const radio of getElement('plannerForm').querySelectorAll('input[name="plannerType"]'))radio.checked=radio.value===(task?.category||'task');const select=getElement('plannerSubject');select.replaceChildren(new Option('No subject',''));subjects.forEach(x=>select.add(new Option(x.name,x.id)));select.value=task?.subject_id||'';getElement('plannerDate').value=task?.due_date||getLocalDateKey(selectedCalendarDate);getElement('plannerNotes').value=task?.description||'';updatePlannerType();getElement('plannerDialog').showModal();}
getElement('plannerForm').querySelectorAll('input[name="plannerType"]').forEach(x=>x.addEventListener('change',updatePlannerType));
async function mutatePlanner(id,payload){if(!currentUser||!plannerReady||plannerBusy)return false;plannerBusy=true;const uid=currentUser.uid;try{let q;if(!id)q=db.from('study_tasks').insert({...payload,user_id:uid});else if(payload)q=db.from('study_tasks').update(payload).eq('id',id).eq('user_id',uid);else q=db.from('study_tasks').delete().eq('id',id).eq('user_id',uid);const rows=checked(await q.select('*'));if(rows.length!==1)throw new Error('Task was not saved or found.');if(currentUser?.uid!==uid)return false;if(!payload)plannerTasks=plannerTasks.filter(x=>x.id!==id);else if(id)plannerTasks=plannerTasks.map(x=>x.id===id?rows[0]:x);else plannerTasks.push(rows[0]);return true;}catch(e){report(e);return false;}finally{plannerBusy=false;displayCalendar();}}
getElement('addDayTask').onclick=()=>openPlanner();getElement('closePlanner').onclick=()=>getElement('plannerDialog').close();getElement('plannerForm').addEventListener('submit',async e=>{e.preventDefault();const title=getElement('plannerName').value.trim();if(!title)return;const btn=e.target.querySelector('[type=submit]');btn.disabled=true;try{if(await mutatePlanner(plannerEdit,{title,category:plannerType(),subject_id:getElement('plannerSubject').value||null,due_date:getElement('plannerDate').value,description:getElement('plannerNotes').value.trim()}))getElement('plannerDialog').close();}finally{btn.disabled=false;}});

const previousMonthButton = getElement("previousMonthButton");
const nextMonthButton = getElement("nextMonthButton");
const todayCalendarButton = getElement("todayCalendarButton");

if (previousMonthButton) {
    previousMonthButton.addEventListener("click", () => {
        calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth()-1, 1);
        selectedCalendarDate = new Date(calendarDate);
        displayCalendar();
    });
}

if (nextMonthButton) {
    nextMonthButton.addEventListener("click", () => {
        calendarDate = new Date(calendarDate.getFullYear(), calendarDate.getMonth()+1, 1);
        selectedCalendarDate = new Date(calendarDate);
        displayCalendar();
    });
}

if (todayCalendarButton) {
    todayCalendarButton.addEventListener("click", () => {
        calendarDate = new Date();
        selectedCalendarDate = new Date();
        displayCalendar();
    });
}

function displayCurrentDate() {
    setText(
        "currentDate",
        new Date().toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric"
        })
    );
}

const lightModeButton = getElement("lightModeButton");
const darkModeButton = getElement("darkModeButton");
const lightCheck = getElement("lightCheck");
const darkCheck = getElement("darkCheck");
const themeMessage = getElement("themeMessage");

function updateThemeButtons(theme) {
    if (lightModeButton) {
        lightModeButton.classList.toggle("active", theme === "light");
    }

    if (darkModeButton) {
        darkModeButton.classList.toggle("active", theme === "dark");
    }

    if (lightCheck) {
        lightCheck.textContent = theme === "light" ? "✓" : "";
    }

    if (darkCheck) {
        darkCheck.textContent = theme === "dark" ? "✓" : "";
    }
}

function setTheme(theme, showMessage = true) {
    const selectedTheme = theme === "dark" ? "dark" : "light";

    document.body.classList.toggle(
        "dark-mode",
        selectedTheme === "dark"
    );

    localStorage.setItem("studySpaceThemeV5", selectedTheme);
    updateThemeButtons(selectedTheme);
    if (localStorage.getItem("studySpaceBackground") === "default") document.body.style.backgroundImage = "";

    if (showMessage && currentUser) saveSettings().catch(report);
    if (themeMessage && showMessage) {
        themeMessage.textContent = selectedTheme === "dark"
            ? "Dark mode is now enabled."
            : "Light mode is now enabled.";
    }
}

function initializeTheme() {
    const savedTheme =
        localStorage.getItem("studySpaceThemeV5") || "dark";

    setTheme(savedTheme, false);
}

if (lightModeButton) {
    lightModeButton.addEventListener("click", () => setTheme("light"));
}

if (darkModeButton) {
    darkModeButton.addEventListener("click", () => setTheme("dark"));
}

const backgroundOptions = document.querySelectorAll(".background-option");
const customBackgroundInput = getElement("customBackgroundInput");
const removeCustomBackgroundButton = getElement("removeCustomBackgroundButton");
const backgroundMessage = getElement("backgroundMessage");

const backgroundPresets = { nature: 'url("images/morning.webp")', space: 'url("images/midnight.webp")' };

function applyBackground(background) {
    document.body.classList.remove("custom-background");

    document.body.style.backgroundImage =
        backgroundPresets[background] || "";

    document.body.style.backgroundSize = "cover";
    document.body.style.backgroundPosition = "center";
    document.body.style.backgroundAttachment = "fixed";

    backgroundOptions.forEach(option => {
        const isSelected =
            option.dataset.background === background;

        option.classList.toggle("active", isSelected);

        const check = option.querySelector(".background-check");

        if (check) check.textContent = isSelected ? "✓" : "";
    });

    localStorage.setItem("studySpaceBackground", background);
    localStorage.removeItem("studySpaceCustomBackground");
}

function applyCustomBackground(imageData) {
    document.body.classList.add("custom-background");

    document.body.style.backgroundImage = `url("${imageData}")`;
    document.body.style.backgroundSize = "cover";
    document.body.style.backgroundPosition = "center";
    document.body.style.backgroundRepeat = "no-repeat";
    document.body.style.backgroundAttachment = "fixed";

    backgroundOptions.forEach(option => {
        option.classList.remove("active");

        const check = option.querySelector(".background-check");
        if (check) check.textContent = "";
    });

    localStorage.setItem("studySpaceBackground", "custom");
}

function initializeBackground() {
    // Select the new midnight wallpaper once when upgrading this version.
    if (!localStorage.getItem("studySpaceMidnightWallpaperV1")) {
        applyBackground("space");
        localStorage.setItem("studySpaceMidnightWallpaperV1", "1");
        return;
    }
    const savedBackground =
        localStorage.getItem("studySpaceBackground") || "space";

    const customImage =
        localStorage.getItem("studySpaceCustomBackground");

    if (savedBackground === "custom" && customImage) {
        applyCustomBackground(customImage);
    } else {
        applyBackground(
            backgroundPresets[savedBackground] !== undefined
                ? savedBackground
                : "space"
        );
    }
}

backgroundOptions.forEach(option => {
    option.addEventListener("click", () => {
        const background = option.dataset.background;

        if (!Object.prototype.hasOwnProperty.call(
            backgroundPresets,
            background
        )) return;

        applyBackground(background);
        saveSettings().catch(report);

        if (backgroundMessage) {
            backgroundMessage.textContent =
                "Background updated successfully.";
        }
    });
});

if (customBackgroundInput) {
    customBackgroundInput.addEventListener("change", event => {
        const file = event.target.files[0];
        if (!file) return;

        if (!file.type.startsWith("image/")) {
            if (backgroundMessage) {
                backgroundMessage.textContent =
                    "Please choose a valid image file.";
            }

            customBackgroundInput.value = "";
            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            if (backgroundMessage) {
                backgroundMessage.textContent =
                    "Please choose an image smaller than 2 MB.";
            }

            customBackgroundInput.value = "";
            return;
        }

        const reader = new FileReader();

        reader.onload = () => {
            try {
                localStorage.setItem(
                    "studySpaceCustomBackground",
                    reader.result
                );

                applyCustomBackground(reader.result);

                if (backgroundMessage) {
                    backgroundMessage.textContent =
                        "Your custom background has been saved.";
                }
            } catch (error) {
                if (backgroundMessage) {
                    backgroundMessage.textContent =
                        "The image could not be saved. Please choose a smaller image.";
                }

                console.error("Background upload error:", error);
            }
        };

        reader.onerror = () => {
            if (backgroundMessage) {
                backgroundMessage.textContent =
                    "Could not read this image. Please try another file.";
            }
        };

        reader.readAsDataURL(file);
    });
}

if (removeCustomBackgroundButton) {
    removeCustomBackgroundButton.addEventListener("click", () => {
        localStorage.removeItem("studySpaceCustomBackground");
        applyBackground("space");

        if (customBackgroundInput) {
            customBackgroundInput.value = "";
        }

        if (backgroundMessage) {
            backgroundMessage.textContent =
                "Your custom background has been removed.";
        }
    });
}

function refreshAllDisplays() {
    displaySubjects();
    displayDashboard();
    displayStudyHistory();
    displayWeeklySummary();
    displayCalendar();
}

let studySpaceInitialized = false;

function initializeStudySpace() {
    if (!studySpaceInitialized) {
        initializeTheme();
        initializeBackground();
        initializeSidebar();
        displayCurrentDate();

        studySpaceInitialized = true;
    }

    displaySubjects();
    updateTimerSettings();
    updateTimerDisplay();
    displayStudyHistory();
    displayWeeklySummary();
    displayDashboard();
    displayCalendar();

    showPage("timer");
}

showLoginScreen();

 document.querySelectorAll(".password-toggle").forEach(button => button.addEventListener("click", () => { const input = getElement(button.dataset.password); const show = input.type === "password"; input.type = show ? "text" : "password"; button.textContent = show ? "Hide" : "Show"; button.setAttribute("aria-pressed", String(show)); }));

function updateRoomClock(){const now=new Date(); document.getElementById("roomClock").textContent=now.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});document.getElementById("roomDate").textContent=now.toLocaleDateString([], {weekday:"long",month:"long",day:"numeric"});}
updateRoomClock();setInterval(updateRoomClock,1000);

getElement("historySearch")?.addEventListener("input", displayStudyHistory);
getElement("quickSubject")?.addEventListener("click", () => { showPage("subjects"); openSubjectDialog(); });

getElement("studyGoalsForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!currentUser) return;
    const daily = Number(getElement("dailyGoalHours").value)*60 + Number(getElement("dailyGoalMinutes").value);
    const weekly = Number(getElement("weeklyGoalHours").value)*60 + Number(getElement("weeklyGoalMinutes").value);
    if (!validGoal(daily, 1440) || !validGoal(weekly, 10080)) {
        setText("studyGoalsMessage", "Enter valid whole minutes for both goals."); return;
    }
    const previous = studyGoals;
    studyGoals = { daily, weekly };
    try { await saveSettings(); } catch(e) { studyGoals = previous; setText("studyGoalsMessage", e.message); return; }
    for (const key of ["daily", "weekly"]) {
        getElement(key + "GoalHours").value = Math.floor(studyGoals[key] / 60);
        getElement(key + "GoalMinutes").value = studyGoals[key] % 60;
    }
    displayDashboard(); displayWeeklySummary();
    setText("studyGoalsMessage", "Your study goals have been saved.");
});

getElement("historyRange")?.addEventListener("change", displayStudyHistory);

// Account disclosure: keyboard and outside-click dismissal.
(() => {
 const toggle = getElement("profileToggle"), panel = getElement("profilePanel");
 function setOpen(open) { panel.hidden = !open; toggle.setAttribute("aria-expanded", String(open)); }
 toggle.addEventListener("click", () => setOpen(panel.hidden));
 document.addEventListener("click", e => { if (!toggle.contains(e.target) && !panel.contains(e.target)) setOpen(false); });
 document.addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) { setOpen(false); toggle.focus(); } });
 logoutButton.addEventListener("click", () => setOpen(false));
})();

(async()=>{
    busy=true;
    try {
        if (explicitRecovery) {
            // Validate the supplied recovery credentials, not an unrelated stored session.
            const data = checked(await db.auth.setSession({access_token: recoveryAccess, refresh_token: recoveryRefresh}));
            if (!data.session) throw new Error('No recovery session');
            const verified = checked(await db.auth.getUser());
            if (!verified.user || verified.user.id !== data.session.user.id) throw new Error('Invalid recovery session');
            history.replaceState(null, '', location.pathname + '?reset=1');
            recoveryActive=true;
            recoveryView('newPasswordForm');
        } else {
            const data=checked(await db.auth.getSession());
            if (recoveryEvent && data.session) {
                recoveryActive=true; recoveryView('newPasswordForm');
            } else if (recoveryLink || recoveryMarker || recoveryParams.has('error')) {
                history.replaceState(null,'',location.pathname);
                recoveryView('forgotForm');
                showAuthMessage('Reset link is invalid or expired. Request a new link.');
            } else if(data.session) await enter(data.session.user);
        }
    } catch(e) {
        if (explicitRecovery) {
            await db.auth.signOut({scope:'local'}).catch(()=>{});
            history.replaceState(null,'',location.pathname);
            recoveryView('forgotForm');
            showAuthMessage('Unable to verify reset link. Request a new link.');
        } else showAuthMessage(e.message);
    } finally {busy=false;}
})();

function prepareCompletionAudio() {
    try { const Audio = window.AudioContext || window.webkitAudioContext; if (!Audio) return; completionAudio ||= new Audio(); completionAudio.resume().catch(()=>{}); } catch(e) { console.warn(e); }
}
function playCompletionSound() {
    if (!completionSoundEnabled || !completionAudio || completionAudio.state !== 'running') return;
    try { const t = completionAudio.currentTime; [523.25,659.25,783.99].forEach((hz,i)=>{ const osc=completionAudio.createOscillator(), gain=completionAudio.createGain(); const at=t+i*.18; osc.frequency.value=hz; gain.gain.setValueAtTime(.0001,at); gain.gain.exponentialRampToValueAtTime(.12,at+.03); gain.gain.exponentialRampToValueAtTime(.0001,at+.32); osc.connect(gain); gain.connect(completionAudio.destination); osc.start(at); osc.stop(at+.33); }); } catch(e) { console.warn(e); }
}
getElement('completionSound').addEventListener('change', async e=>{
    const input=e.target, previous=completionSoundEnabled;
    if (!currentUser) { input.checked=previous; return; }
    completionSoundEnabled=input.checked; input.disabled=true;
    if (completionSoundEnabled) prepareCompletionAudio();
    try { await saveSettings(); setText('soundMessage','Sound preference saved.'); }
    catch(err) { completionSoundEnabled=previous; input.checked=previous; setText('soundMessage',err.message); }
    finally { input.disabled=false; }
});

// Keep the mobile dock out of the way while the software keyboard is open.
if (window.visualViewport) {
    const updateKeyboardLayout = () => {
        const editing = document.activeElement?.matches('input, textarea, select');
        document.body.classList.toggle('mobile-keyboard', window.innerWidth <= 760 && !!editing && window.innerHeight - window.visualViewport.height > 120);
    };
    window.visualViewport.addEventListener('resize', updateKeyboardLayout);
    document.addEventListener('focusin', updateKeyboardLayout);
    document.addEventListener('focusout', () => requestAnimationFrame(updateKeyboardLayout));
}

// Original, locally hosted focus audio. Never autoplay on sign-in.
{
    const audio = getElement('focusSoundAudio');
    const panel = getElement('focusSoundPanel');
    const toggle = getElement('focusSoundToggle');
    const track = getElement('focusSoundTrack');
    const volume = getElement('focusSoundVolume');
    const play = getElement('focusSoundPlay');
    const status = getElement('focusSoundStatus');
    const files = ['midnight','rain','piano','library'];
    const motion = getElement('ambientMotion');
    let audible = false;
    let source = 'ambient';
    const external = getElement('loungeExternal'), ambient = getElement('loungeAmbient'), player = getElement('loungePlayer'), link = getElement('loungeUrl'), externalStatus = getElement('loungeStatus'), externalMotion = getElement('loungeMotion');
    let externalActive = false, externalPlaying = false, externalGeneration = 0, externalController = null;
    const apiPromises = {};
    function playerAPI(kind){
        if(apiPromises[kind]) return apiPromises[kind];
        apiPromises[kind] = new Promise((resolve,reject)=>{
            const ready = kind==='spotify' ? 'onSpotifyIframeApiReady' : 'onYouTubeIframeAPIReady';
            if(kind==='youtube' && window.YT?.Player){resolve(window.YT);return;}
            const previous=window[ready];
            window[ready]=api=>{try{previous?.(api);}finally{resolve(kind==='spotify'?api:window.YT);}};
            const script=document.createElement('script');
            script.src=kind==='spotify'?'https://open.spotify.com/embed/iframe-api/v1':'https://www.youtube.com/iframe_api';
            script.onerror=()=>reject(new Error('Player API unavailable'));
            document.head.append(script);
            setTimeout(()=>reject(new Error('Player API timed out')),15000);
        }).catch(error=>{delete apiPromises[kind];throw error;});
        return apiPromises[kind];
    }
    function syncMotion(){ document.body.dataset.musicSource=source; document.body.classList.toggle('ambient-playing', motion.checked && !appContainer.hidden && (source === "ambient" ? audible && !audio.paused : externalActive && (externalPlaying || externalMotion.checked))); }
    function stopMotion(){ audible=false; syncMotion(); }
    audio.addEventListener('playing',()=>{audible=true;syncMotion();});
    ['pause','ended','waiting','error','emptied'].forEach(event=>audio.addEventListener(event,stopMotion));
    let request = 0;
    const stored = (key, fallback) => { try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; } };
    const remember = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
    motion.checked = stored('ssAmbientMotion','true') !== 'false';
    motion.addEventListener('change',()=>{remember('ssAmbientMotion',String(motion.checked));syncMotion();});
    track.value = files[Number(stored('ssFocusTrack',0))] ? stored('ssFocusTrack','0') : '0';
    volume.value = stored('ssFocusVolume','35');
    function setVolume(){ audio.volume = Number(volume.value)/100; setText('focusSoundPercent',volume.value+'%'); remember('ssFocusVolume',volume.value); }
    setVolume();
    const mobileLounge = matchMedia('(max-width: 850px)');
    const backdrop = getElement('focusSoundBackdrop');
    function open(value){
        panel.hidden=!value; toggle.setAttribute('aria-expanded',String(value));
        backdrop.hidden=!value || !mobileLounge.matches;
        if(value && mobileLounge.matches) getElement('focusSoundClose').focus({preventScroll:true});
    }
    backdrop.addEventListener('click',()=>{open(false);toggle.focus({preventScroll:true});});
    let drag=null, suppressClick=false;
    function place(x,y){
        const w=toggle.offsetWidth,h=toggle.offsetHeight;
        x=Math.max(8,Math.min(x,innerWidth-w-8));
        y=Math.max(8,Math.min(y,innerHeight-h-8));
        toggle.style.setProperty('--lounge-x',x+'px');
        toggle.style.setProperty('--lounge-y',y+'px');
        return {x,y};
    }
    function restorePosition(){
        backdrop.hidden=panel.hidden || !mobileLounge.matches;
        if(!mobileLounge.matches || appContainer.hidden)return;
        try{const pos=JSON.parse(stored('ssLoungePosition','null'));if(pos && Number.isFinite(pos.x) && Number.isFinite(pos.y))place(pos.x,pos.y);}catch{}
    }
    toggle.addEventListener('pointerdown',e=>{
        if(!mobileLounge.matches || !e.isPrimary || e.button!==0)return;
        suppressClick=false;
        const r=toggle.getBoundingClientRect();
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top,moved:false};
        toggle.setPointerCapture(e.pointerId);
    });
    toggle.addEventListener('pointermove',e=>{
        if(!drag || drag.id!==e.pointerId)return;
        const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
        if(!drag.moved && Math.hypot(dx,dy)<8)return;
        drag.moved=true; place(drag.left+dx,drag.top+dy);
    });
    function finishDrag(e){
        if(!drag || drag.id!==e.pointerId)return;
        if(drag.moved){const r=toggle.getBoundingClientRect();remember('ssLoungePosition',JSON.stringify(place(r.left,r.top)));suppressClick=true;}
        drag=null;
    }
    toggle.addEventListener('pointerup',finishDrag);
    toggle.addEventListener('pointercancel',finishDrag);
    toggle.addEventListener('lostpointercapture',finishDrag);
    toggle.addEventListener('click',e=>{if(suppressClick && e.detail!==0){suppressClick=false;return;}suppressClick=false;open(panel.hidden);});
    window.addEventListener('resize',restorePosition);
    mobileLounge.addEventListener('change',restorePosition);
    new MutationObserver(restorePosition).observe(appContainer,{attributes:true,attributeFilter:['hidden']});
    restorePosition();
    getElement('focusSoundClose').addEventListener('click',()=>{open(false);toggle.focus();});
    panel.addEventListener('keydown',e=>{if(e.key==='Escape'){open(false);toggle.focus();}});
    async function start(){
        const token=++request;
        if(!currentUser || source !== "ambient")return;
        if(!audio.getAttribute('src')) audio.src='audio/'+files[Number(track.value)]+'.mp3';
        try { await audio.play(); if(token===request && currentUser) status.textContent='Playing · Loops continuously'; else if(!currentUser || source !== "ambient") audio.pause(); }
        catch { if(token===request) status.textContent='Playback unavailable. Tap Play to retry.'; }
    }
    function choose(index){ const playing=!audio.paused; ++request; audio.pause(); track.value=String(index); remember('ssFocusTrack',track.value); audio.src='audio/'+files[index]+'.mp3'; if(playing) start(); else status.textContent='Ready to play'; }
    track.addEventListener('change',()=>choose(Number(track.value)));
    getElement('focusSoundPrev').addEventListener('click',()=>choose((Number(track.value)+3)%4));
    getElement('focusSoundNext').addEventListener('click',()=>choose((Number(track.value)+1)%4));
    play.addEventListener('click',()=>{if(audio.paused)start();else{++request;audio.pause();}});
    audio.addEventListener('play',()=>{play.textContent='Pause';toggle.classList.add('sound-playing');});
    audio.addEventListener('pause',()=>{play.textContent='Play';toggle.classList.remove('sound-playing');status.textContent='Paused';});
    audio.addEventListener('error',()=>{status.textContent='Audio could not load. Try another sound.';});
    volume.addEventListener('input',setVolume);
    function stopExternal(){ ++externalGeneration; try{externalController?.destroy();}catch{} externalController=null; player.replaceChildren(); externalActive=false; externalPlaying=false; externalMotion.checked=false; syncMotion(); }
    function embedUrl(raw, kind){
        const u=new URL(raw); if(u.protocol!=='https:') throw Error('Use an HTTPS music link.');
        if(kind==='spotify'){
            if(u.hostname!=='open.spotify.com') throw Error('Use a Spotify link.');
            const match=u.pathname.match(/^\/(?:intl-[a-z-]+\/)?(?:embed\/)?(playlist|album|track|artist)\/([A-Za-z0-9]{22})\/?$/);
            if(!match) throw Error('Use a Spotify playlist, album, artist or track link.');
            return 'https://open.spotify.com/embed/'+match[1]+'/'+match[2];
        }
        if(!['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com','youtu.be'].includes(u.hostname)) throw Error('Use a YouTube link.');
        const list=u.searchParams.get('list');
        if(list && /^[A-Za-z0-9_-]{10,100}$/.test(list)) return 'https://www.youtube.com/embed/videoseries?list='+list;
        const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v')||u.pathname.match(/^\/(?:live|shorts|embed)\/([A-Za-z0-9_-]+)$/)?.[1];
        if(!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) throw Error('Use a YouTube video or playlist link.');
        return 'https://www.youtube.com/embed/'+id;
    }
    async function loadExternal(raw){
        try {
            const kind=source, url=embedUrl(raw,kind); stopExternal();
            const generation=externalGeneration;
            const valid=()=>generation===externalGeneration && source===kind && !appContainer.hidden;
            const update=playing=>{if(valid()){externalPlaying=playing;syncMotion();}};
            function fallback(){
                if(!valid())return;
                const frame=document.createElement('iframe'); frame.src=url; frame.title=kind==='spotify'?'Spotify player':'YouTube player'; frame.allow='autoplay; encrypted-media; fullscreen; picture-in-picture'; frame.allowFullscreen=true; frame.referrerPolicy='strict-origin-when-cross-origin'; frame.className='lounge-frame '+kind; player.replaceChildren(frame);
                externalStatus.textContent='Automatic detection unavailable. Use the manual animation switch.';
            }
            externalActive=true; remember('ssLoungeLink-'+kind,raw);
            externalStatus.textContent='Loading official player…';
            try {
                const api=await playerAPI(kind); if(!valid())return;
                const mount=document.createElement('div'); player.replaceChildren(mount);
                if(kind==='spotify'){
                    const parts=new URL(url).pathname.split('/');
                    api.createController(mount,{uri:'spotify:'+parts[2]+':'+parts[3],width:'100%',height:352},controller=>{
                        if(!valid()){controller.destroy();return;}
                        externalController=controller;
                        controller.addListener('playback_update',event=>update(event.data.isPaused===false && !event.data.isBuffering));
                        externalStatus.textContent='Press play. Animations follow playback when supported.';
                    });
                }else{
                    const parsed=new URL(url), list=parsed.searchParams.get('list');
                    const options={width:'100%',height:200,playerVars:{playsinline:1,origin:location.origin},events:{onReady:()=>{if(valid())externalStatus.textContent='Press play to start animations.';},onStateChange:event=>update(event.data===1),onError:()=>{update(false);if(valid())externalStatus.textContent='Video unavailable or embedding restricted.';}}};
                    if(list){options.playerVars.listType='playlist';options.playerVars.list=list;}else options.videoId=parsed.pathname.split('/').pop();
                    externalController=new api.Player(mount,options);
                }
            }catch{fallback();}
        } catch(e){externalStatus.textContent=e.message;}
    }
    function switchSource(next){
        if(next===source)return; ++request; audio.pause(); stopExternal(); source=next; syncMotion();
        panel.dataset.source=source; ambient.hidden=source!=='ambient'; external.hidden=source==='ambient';
        panel.querySelectorAll('[data-source]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.source===source)));
        if(source!=='ambient'){
            link.value=stored('ssLoungeLink-'+source,source==='spotify'?'https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn':'https://www.youtube.com/watch?v=jfKfPfyJRdk');
            externalStatus.textContent='Load a playlist or video to begin.';
        }
    }
    panel.querySelectorAll('[data-source]').forEach(b=>b.addEventListener('click',()=>switchSource(b.dataset.source)));
    getElement('loungeForm').addEventListener('submit',e=>{e.preventDefault();if(currentUser && source!=='ambient')loadExternal(link.value.trim());});
    getElement('loungeStop').addEventListener('click',()=>{stopExternal();externalStatus.textContent='Player stopped.';});
    externalMotion.addEventListener('change',syncMotion);
    new MutationObserver(()=>{if(appContainer.hidden){++request;audio.pause();stopExternal();switchSource('ambient');stopMotion();open(false);}}).observe(appContainer,{attributes:true,attributeFilter:['hidden']});
}

// Separate local glass preferences for both themes.
{
 const opacity=getElement('panelOpacity'),blur=getElement('panelBlur'),preview=document.querySelector('.appearance-preview');
 const defaults={dark:{opacity:60,blur:0},light:{opacity:60,blur:0}};
 const prefs=JSON.parse(JSON.stringify(defaults));
 const bounded=(v,min,max,fallback)=>typeof v==='number'&&Number.isFinite(v)?Math.min(max,Math.max(min,v)):fallback;
 for(const theme of ['dark','light']){try{const v=JSON.parse(localStorage.getItem(theme==='dark'?'ssDarkAppearance':'ssLightAppearance')||'{}')||{};prefs[theme]={opacity:bounded(v.opacity,20,90,defaults[theme].opacity),blur:bounded(v.blur,0,20,defaults[theme].blur)};}catch{}}
 let selected=document.body.classList.contains('dark-mode')?'dark':'light';
 function apply(){for(const t of ['dark','light']){document.documentElement.style.setProperty(`--${t}-panel-opacity`,prefs[t].opacity/100);document.documentElement.style.setProperty(`--${t}-panel-blur`,prefs[t].blur+'px');}preview.dataset.previewTheme=selected;opacity.value=prefs[selected].opacity;blur.value=prefs[selected].blur;getElement('panelOpacityValue').textContent=opacity.value+'%';getElement('panelBlurValue').textContent=blur.value+'px';document.querySelectorAll('[data-panel-theme]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.panelTheme===selected)));}
 function save(){try{localStorage.setItem(selected==='dark'?'ssDarkAppearance':'ssLightAppearance',JSON.stringify(prefs[selected]));}catch{}apply();}
 document.querySelectorAll('[data-panel-theme]').forEach(b=>b.addEventListener('click',()=>{selected=b.dataset.panelTheme;apply();}));
 for(const input of [opacity,blur])input.addEventListener('input',()=>{prefs[selected]={opacity:Number(opacity.value),blur:Number(blur.value)};save();});
 getElement('resetDarkAppearance').addEventListener('click',()=>{prefs[selected]={...defaults[selected]};save();});
 let last=document.body.classList.contains('dark-mode');new MutationObserver(()=>{const dark=document.body.classList.contains('dark-mode');if(dark!==last){last=dark;selected=dark?'dark':'light';apply();}}).observe(document.body,{attributes:true,attributeFilter:['class']});apply();
}
