import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const recoveryLink = new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery';
const recoveryMarker = new URLSearchParams(location.search).get('reset') === '1';
const db = createClient('https://ujzctrslercjyudbgyis.supabase.co', 'sb_publishable_cEA3YnFwrJJkN23UDk3wtA_cLv-5g00');
let busy = false;
let recoveryActive = false;
let recoveryEvent = false;
db.auth.onAuthStateChange((event) => { if(event === 'PASSWORD_RECOVERY') recoveryEvent = true; });
function checked(result) { if (result.error) throw result.error; return result.data; }
function report(error) { console.error(error); alert('Database operation failed: ' + error.message); }
function uuid() { return crypto.randomUUID(); }

let currentUser = null;
let subjects = [];
let studySessions = [];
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
    subjects = checked(a).map(x=>normalizeSubject({id:x.id,name:x.name,goalHours:x.goal_hours,initialHours:x.initial_hours,examDate:x.exam_date,notes:x.notes}));
    studySessions = checked(b).map(x=>({id:x.id,subjectId:x.subject_id,subjectName:x.subject_name,startTime:x.started_at,endTime:x.studied_at,durationMs:x.duration_seconds*1000}));
    const settings=checked(c);
    studyGoals={daily:settings?.daily_goal ?? 180,weekly:settings?.weekly_goal ?? 1260};
    localStorage.setItem('studySpaceThemeV5',settings?.theme ?? 'dark');
    localStorage.setItem('studySpaceBackground',settings?.wallpaper === 'morning' ? 'nature':'space');
    localStorage.setItem('studySpaceMidnightWallpaperV1','1');
}
async function saveSettings() {
    if (!currentUser) return;
    checked(await db.from('user_settings').upsert({user_id:currentUser.uid,daily_goal:studyGoals.daily,weekly_goal:studyGoals.weekly,theme:localStorage.getItem('studySpaceThemeV5') || 'dark',wallpaper:localStorage.getItem('studySpaceBackground')==='nature'?'morning':'midnight'}));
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
    getElement("dailyGoalMinutes").value = studyGoals.daily;
    getElement("weeklyGoalMinutes").value = studyGoals.weekly;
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
    currentUser = null;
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
    try { const url=new URL(location.pathname,location.origin); url.searchParams.set('reset','1');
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
        const data=checked(await db.auth.signUp({email,password,options:{data:{full_name:name}}}));
        if(data.session) await enter(data.user); else showAuthMessage('Check your email to confirm your account, then sign in.');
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
        notes: subject.notes || ""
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
        weekly: "Weekly Summary",
        calendar: "Calendar",
        settings: "Settings"
    };

    setText("currentPageName", names[pageId] || "StudySpace");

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

    return previousHours * 60 * 60 * 1000 + trackedTime;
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

    subjects.forEach(subject => {
        const studyTime = getSubjectStudyTime(subject.id);
        const goalTime = subject.goalHours * 3600000;

        const percentage = goalTime > 0
            ? Math.min(Math.round(studyTime / goalTime * 100), 100)
            : 0;

        const remainingTime = Math.max(goalTime - studyTime, 0);

        const item = document.createElement("div");
        item.className = "subject-item";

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
        progressFill.style.width = `${percentage}%`;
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

        item.append(details, deleteButton);
        allSubjectsList.appendChild(item);


    });

    if (subjectsCount) {
        subjectsCount.textContent =
            `${subjects.length} ${subjects.length === 1 ? "subject" : "subjects"}`;
    }
}

async function addSubject(name, goalHours, initialHours, examDate, notes) {
    const cleanName = name.trim();

    if (!cleanName) return "Please enter a subject name.";

    if (subjects.some(subject =>
        subject.name.toLowerCase() === cleanName.toLowerCase()
    )) {
        return "This subject already exists.";
    }

    if (!Number.isFinite(goalHours) || goalHours <= 0) {
        return "Please enter a valid goal greater than 0 hours.";
    }

    if (!Number.isFinite(initialHours) || initialHours < 0) {
        return "Please enter valid previous study hours.";
    }

    if (initialHours > goalHours) {
        return "Hours already done cannot be greater than the goal hours.";
    }

    if (examDate && Number.isNaN(new Date(`${examDate}T00:00:00`).getTime())) {
        return "Please enter a valid exam date.";
    }

    const subject = {
        id: uuid(),
        name: cleanName,
        goalHours,
        initialHours,
        examDate,
        notes: notes.trim()
    };

    try { checked(await db.from('subjects').insert({id:subject.id,user_id:currentUser.uid,name:subject.name,goal_hours:goalHours,initial_hours:initialHours,exam_date:examDate||null,notes:subject.notes})); } catch(e){return e.message;}
    subjects.push(subject);

    displaySubjects();
    displayDashboard();
    displayWeeklySummary();

    return "";
}

if (subjectForm) {
    subjectForm.addEventListener("submit", async event => {
        event.preventDefault();

        if(busy)return; busy=true;
        const result = await addSubject(
            subjectNameInput.value,
            Number(subjectGoalInput.value),
            Number(subjectInitialHoursInput.value),
            subjectExamDateInput.value,
            subjectNotesInput.value
        );

        busy=false;
        if (message) {
            message.textContent = result || "Subject added successfully.";
        }

        if (!result) {
            subjectForm.reset();
            subjectGoalInput.value = 40;
            subjectInitialHoursInput.value = 0;
        }
    });
}



async function deleteSubject(subjectId) {
    if (selectedSubject === subjectId && timerStatus !== "stopped") {
        alert("Save or reset the current session before deleting this subject.");
        return;
    }

    if (!confirm("Are you sure you want to delete this subject?")) return;

    try { checked(await db.from('subjects').delete().eq('id',subjectId).eq('user_id',currentUser.uid)); } catch(e){report(e);return;}
    subjects = subjects.filter(subject => subject.id !== subjectId);
    studySessions.forEach(x=>{if(x.subjectId===subjectId)x.subjectId=null;});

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

if (customMinutes) {
    customMinutes.addEventListener("input", updateTimerSettings);
    customSeconds.addEventListener("input", updateTimerSettings);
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
    setText("weeklyPreviewTime", formatReadableTime(weeklyTotal));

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

    if (sorted.length === 0) {
        list.innerHTML =
            query ? '<p class="empty-message">No matching sessions.</p>' : '<p class="empty-message">Your saved sessions will appear here.</p>';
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
        group.open = openDates.has(key) || Boolean(query);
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

        const details = document.createElement("div");

        const title = document.createElement("h4");
        title.textContent = session.subjectName || "Unknown subject";

        const date = document.createElement("p");
        const sessionDate = getSessionDate(session);

        const start = session.startTime ? new Date(session.startTime) : null;
        date.textContent = sessionDate
            ? `${start && !Number.isNaN(start.getTime()) ? start.toLocaleTimeString() + " – " : ""}${sessionDate.toLocaleTimeString()}`
            : "Unknown date";

        details.append(title, date);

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

    setText("weeklyStudyTime", formatReadableTime(total));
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

    const subjectTotals = {};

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

            progressBar.appendChild(progressFill);
            item.append(details, progressBar);
            list.appendChild(item);
        });
}

function displayWeeklyChart(weeklySessions) {
    const charts = [
        getElement("weeklyPreviewChart"),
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
    setText("calendarActiveDays", activeDayCount);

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

        dayElement.title =
            `${date.toDateString()} - ${formatReadableTime(dailyTotal)}`;

        dayElement.addEventListener("click", () => {
            selectedCalendarDate = new Date(date);
            displayCalendar();
            displaySelectedCalendarDay();
        });

        calendarDays.appendChild(dayElement);
    }

    displaySelectedCalendarDay();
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

const previousMonthButton = getElement("previousMonthButton");
const nextMonthButton = getElement("nextMonthButton");
const todayCalendarButton = getElement("todayCalendarButton");

if (previousMonthButton) {
    previousMonthButton.addEventListener("click", () => {
        calendarDate.setMonth(calendarDate.getMonth() - 1);
        displayCalendar();
    });
}

if (nextMonthButton) {
    nextMonthButton.addEventListener("click", () => {
        calendarDate.setMonth(calendarDate.getMonth() + 1);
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
getElement("quickSubject")?.addEventListener("click", () => { showPage("subjects"); getElement("subjectName")?.focus(); });

getElement("studyGoalsForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!currentUser) return;
    const daily = Number(getElement("dailyGoalMinutes").value);
    const weekly = Number(getElement("weeklyGoalMinutes").value);
    if (!validGoal(daily, 1440) || !validGoal(weekly, 10080)) {
        setText("studyGoalsMessage", "Enter valid whole minutes for both goals."); return;
    }
    const previous = studyGoals;
    studyGoals = { daily, weekly };
    try { await saveSettings(); } catch(e) { studyGoals = previous; setText("studyGoalsMessage", e.message); return; }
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

(async()=>{busy=true;try {const data=checked(await db.auth.getSession()); if(recoveryEvent || recoveryLink || recoveryMarker) {
    if(data.session && recoveryEvent) { recoveryActive=true; recoveryView('newPasswordForm'); }
    else { if(data.session) checked(await db.auth.signOut({scope:'local'})); history.replaceState(null,'',location.pathname); recoveryView('forgotForm'); showAuthMessage('Reset link is invalid or expired. Request a new link.'); }
} else if(data.session) await enter(data.session.user);} catch(e){showAuthMessage(e.message);} finally{busy=false;}})();
