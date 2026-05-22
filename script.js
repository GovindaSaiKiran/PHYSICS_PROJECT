// --- State & Variables ---
let cycles = 0;
let vth = 1.5; // Mean Erased state
let fgCharge = 0;
let health = 100.0;
let isProgrammed = false;
let isAnimating = false;

const BLOCK_SIZE = 1024;
let blockVth = Array.from({length: BLOCK_SIZE}, () => 1.5 + (Math.random() * 0.1 - 0.05));

// Config Constants
const VTH_ERASE_BASE = 1.5;
const VTH_PROG_BASE = 4.0;
const MAX_HEALTH_CYCLES = 10000;
const DEGRADATION_RATE = 0.4; // Maximum voltage shift spread

// Data arrays for Charts
let labelsHistory = [0];
let vthData = [1.5];
let endurProgData = [4.0];
let endurEraseData = [1.5];
let chargeTimeLabels = [];
let chargeData = [];

// --- DOM Elements ---
const elCycles = document.getElementById('valCycles');
const elVth = document.getElementById('valVth');
const elCharge = document.getElementById('valCharge');
const elHealth = document.getElementById('valHealth');
const elState = document.getElementById('valState');
const fgElement = document.getElementById('floatingGate');
const errorWarning = document.getElementById('errorWarning');

// Controls
const sliderVprog = document.getElementById('sliderVprog');
const lblVprog = document.getElementById('lblVprog');
const sliderVerase = document.getElementById('sliderVerase');
const lblVerase = document.getElementById('lblVerase');
const sliderPulse = document.getElementById('sliderPulse');
const lblPulse = document.getElementById('lblPulse');

const btnProgram = document.getElementById('btnProgram');
const btnErase = document.getElementById('btnErase');
const btnRead = document.getElementById('btnRead');
const btnTest100 = document.getElementById('btnTest100');
const btnTest1k = document.getElementById('btnTest1k');
const btnTest10k = document.getElementById('btnTest10k');
const btnReset = document.getElementById('btnReset');

const voltageIndicator = document.getElementById('voltageIndicator');

// Theme toggle removed

// Update slider labels
sliderVprog.addEventListener('input', (e) => lblVprog.innerText = e.target.value);
sliderVerase.addEventListener('input', (e) => lblVerase.innerText = e.target.value);
sliderPulse.addEventListener('input', (e) => lblPulse.innerText = e.target.value);


// --- Chart.js Setup ---
Chart.defaults.color = '#495057';
Chart.defaults.font.family = "'Outfit', sans-serif";

const commonOptions = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 300 },
    plugins: { 
        legend: { display: false },
        tooltip: {
            backgroundColor: 'rgba(33, 37, 41, 0.9)',
            titleFont: { family: 'Outfit', size: 13 },
            bodyFont: { family: 'JetBrains Mono', size: 13 },
            padding: 10,
            cornerRadius: 4,
            displayColors: false
        }
    },
    scales: {
        x: { grid: { color: 'rgba(0, 0, 0, 0.05)' } },
        y: { grid: { color: 'rgba(0, 0, 0, 0.05)' } }
    }
};

const ctxVth = document.getElementById('vthChart').getContext('2d');
const vthChart = new Chart(ctxVth, {
    type: 'line',
    data: {
        labels: labelsHistory,
        datasets: [{
            label: 'Threshold Voltage (V)',
            data: vthData,
            borderColor: '#0d6efd',
            backgroundColor: 'rgba(13, 110, 253, 0.1)',
            borderWidth: 2,
            fill: true,
            tension: 0.1,
            pointRadius: 0,
            pointHoverRadius: 4
        }]
    },
    options: {
        ...commonOptions,
        scales: {
            ...commonOptions.scales,
            y: { min: 0, max: 6, title: { display: true, text: 'Voltage (V)' } }
        }
    }
});

const ctxEndur = document.getElementById('enduranceChart').getContext('2d');
const enduranceChart = new Chart(ctxEndur, {
    type: 'line',
    data: {
        labels: labelsHistory,
        datasets: [
            {
                label: 'Programmed Vth Target',
                data: endurProgData,
                borderColor: '#0d6efd',
                borderWidth: 2,
                borderDash: [5, 5],
                pointRadius: 0,
                tension: 0.1
            },
            {
                label: 'Erased Vth Target',
                data: endurEraseData,
                borderColor: '#198754',
                borderWidth: 2,
                borderDash: [5, 5],
                pointRadius: 0,
                tension: 0.1
            }
        ]
    },
    options: {
        ...commonOptions,
        scales: {
            ...commonOptions.scales,
            x: { title: { display: true, text: 'P/E Cycles' } },
            y: { min: 0, max: 6, title: { display: true, text: 'Voltage Bounds (V)' } }
        }
    }
});

const ctxCharge = document.getElementById('chargeChart').getContext('2d');
const chargeChart = new Chart(ctxCharge, {
    type: 'line',
    data: {
        labels: [],
        datasets: [{
            label: 'FG Charge (%)',
            data: [],
            borderColor: '#6c757d',
            backgroundColor: 'rgba(108, 117, 125, 0.1)',
            borderWidth: 2,
            fill: true,
            tension: 0.1,
            pointRadius: 0,
            pointHoverRadius: 4
        }]
    },
    options: {
        ...commonOptions,
        scales: {
            ...commonOptions.scales,
            x: { title: { display: true, text: 'Time (µs)' }, ticks: { maxTicksLimit: 6 } },
            y: { min: 0, max: 100, title: { display: true, text: 'Charge Level %' } }
        }
    }
});

// Histogram Chart Setup
const ctxHist = document.getElementById('histogramChart').getContext('2d');
const histogramChart = new Chart(ctxHist, {
    type: 'bar',
    data: {
        labels: [],
        datasets: [{
            label: 'Cell Count',
            data: [],
            backgroundColor: '#8b5cf6', // Vibrant Purple
            borderRadius: 4
        }]
    },
    options: {
        ...commonOptions,
        scales: {
            ...commonOptions.scales,
            x: { title: { display: true, text: 'Threshold Voltage (V)' } },
            y: { title: { display: true, text: 'Count' } }
        }
    }
});

function updateHistogram() {
    let bins = new Array(61).fill(0); // 0.0V to 6.0V in 0.1V steps
    let labels = [];
    for (let i = 0; i <= 60; i++) labels.push((i * 0.1).toFixed(1));
    
    for (let i = 0; i < BLOCK_SIZE; i++) {
        let binIdx = Math.floor(blockVth[i] * 10);
        if (binIdx < 0) binIdx = 0;
        if (binIdx > 60) binIdx = 60;
        bins[binIdx]++;
    }
    
    histogramChart.data.labels = labels;
    histogramChart.data.datasets[0].data = bins;
    histogramChart.update();
}

// Initial histogram plot
updateHistogram();

function updateChartThemes() {
    // Removed theme toggle logic
}


// --- Physics Models & Logic ---

function getDegradationFactor(cycleCount) {
    // Logarithmic degradation curve typical for oxide wear out
    let logCycle = Math.log10(cycleCount + 1);
    let maxLog = Math.log10(MAX_HEALTH_CYCLES);
    let factor = DEGRADATION_RATE * (logCycle / maxLog);
    // Accelerate degradation slightly after 10k
    if (cycleCount > MAX_HEALTH_CYCLES) {
        factor += (cycleCount - MAX_HEALTH_CYCLES) * 0.00005;
    }
    return Math.min(factor, 1.5); // Cap the shift
}

function calculateVth(action, v_apply, duration) {
    let degFactor = getDegradationFactor(cycles);

    let vth_erase_target = VTH_ERASE_BASE + degFactor;
    let vth_prog_target = VTH_PROG_BASE - degFactor;

    // FN Tunneling efficiency simplified model based on voltage and duration
    let base_efficiency;
    if (action === 'program') {
        base_efficiency = (v_apply / 18.0) * (duration / 100.0);
    } else {
        base_efficiency = (Math.abs(v_apply) / 18.0) * (duration / 100.0);
    }
    
    base_efficiency = Math.min(Math.max(base_efficiency, 0.1), 2.0);

    let sumVth = 0;
    
    for (let i = 0; i < BLOCK_SIZE; i++) {
        // Add variations per cell to simulate natural differences in oxide thickness
        let cell_efficiency = base_efficiency * (0.9 + Math.random() * 0.2); 
        let cell_target_variation = (Math.random() - 0.5) * 0.3; // Target varies slightly
        
        let cell_v = blockVth[i];
        
        if (action === 'program') {
            let target = vth_prog_target + cell_target_variation;
            let newVth = cell_v + (target - cell_v) * (1 - Math.exp(-cell_efficiency * 2.5));
            blockVth[i] = Math.min(newVth, target + 0.5); 
        } else if (action === 'erase') {
            let target = vth_erase_target + cell_target_variation;
            let newVth = cell_v - (cell_v - target) * (1 - Math.exp(-cell_efficiency * 2.5));
            blockVth[i] = Math.max(newVth, target - 0.5);
        }
        
        sumVth += blockVth[i];
    }
    
    return sumVth / BLOCK_SIZE; // Return the mean
}

function updateCellHealth() {
    let degFactor = getDegradationFactor(cycles);
    let vth_e = VTH_ERASE_BASE + degFactor;
    let vth_p = VTH_PROG_BASE - degFactor;
    
    let currentWindow = vth_p - vth_e;
    let originalWindow = VTH_PROG_BASE - VTH_ERASE_BASE;
    
    health = Math.max(0, (currentWindow / originalWindow) * 100);
    
    if (health < 30) {
        errorWarning.classList.remove('hidden');
    } else {
        errorWarning.classList.add('hidden');
    }
}

// --- Visual Animations ---
function createElectronParticles(action) {
    const subContainer = document.getElementById('subElectrons');
    const fgContainer = document.getElementById('fgElectrons');
    
    subContainer.innerHTML = '';
    fgContainer.innerHTML = '';

    const numElectrons = 18;
    for (let i = 0; i < numElectrons; i++) {
        let el = document.createElement('div');
        el.className = 'electron';
        el.style.left = `${Math.random() * 80 + 10}%`;
        el.style.animationDelay = `${Math.random() * 0.3}s`;
        
        if (action === 'program') {
            el.classList.add('tunnel-up');
            subContainer.appendChild(el);
        } else {
            el.classList.add('tunnel-down');
            fgContainer.appendChild(el);
        }
    }
    
    setTimeout(() => {
        subContainer.innerHTML = '';
        fgContainer.innerHTML = '';
    }, 1000);
}

function animateChargeGraph(action, duration) {
    chargeTimeLabels = [];
    chargeData = [];
    let steps = 25;
    let stepTime = duration / steps;
    
    let startCharge = action === 'program' ? 0 : 100;
    let targetCharge = action === 'program' ? 100 : 0;
    
    // Smooth rendering
    for (let i = 0; i <= steps; i++) {
        chargeTimeLabels.push((i * stepTime).toFixed(0));
        let progress = i / steps;
        let val;
        if (action === 'program') {
            val = startCharge + (targetCharge - startCharge) * (1 - Math.exp(-progress * 4));
        } else {
            val = startCharge - (startCharge - targetCharge) * (1 - Math.exp(-progress * 4));
        }
        chargeData.push(val);
    }
    
    chargeChart.data.labels = chargeTimeLabels;
    chargeChart.data.datasets[0].data = chargeData;
    chargeChart.update();
}

function toggleButtonsState(disabled) {
    const buttons = document.querySelectorAll('button');
    buttons.forEach(b => {
        if (b.id !== 'themeToggle') {
            b.disabled = disabled;
        }
    });
}

// --- Core Operations ---
async function performOperation(action, isMass = false) {
    if (isAnimating && !isMass) return;
    
    if (!isMass) {
        isAnimating = true;
        toggleButtonsState(true);
    }

    let v_apply = action === 'program' ? parseFloat(sliderVprog.value) : parseFloat(sliderVerase.value);
    let duration = parseFloat(sliderPulse.value);

    // UI Updates
    if (!isMass) {
        voltageIndicator.innerText = `${v_apply}V`;
        voltageIndicator.classList.add('active');
        createElectronParticles(action);
        animateChargeGraph(action, duration);
    }

    // Physics math
    vth = calculateVth(action, v_apply, duration);
    
    // Determine state
    if (action === 'program') {
        isProgrammed = true;
        fgCharge = 100;
        fgElement.classList.add('programmed');
        elState.innerText = 'PROGRAMMED';
        elState.className = 'metric-value state-programmed';
    } else {
        isProgrammed = false;
        fgCharge = 0;
        fgElement.classList.remove('programmed');
        elState.innerText = 'ERASED';
        elState.className = 'metric-value state-erased';
        cycles++; // Increment cycle on erase (completing a P/E pair)
    }

    updateCellHealth();

    // Data logging (downsample for massive arrays to keep chart fast)
    let logInterval = Math.max(1, Math.floor(cycles / 100));
    if (!isMass || cycles % logInterval === 0 || cycles <= 10) {
        labelsHistory.push(cycles);
        vthData.push(vth);
        
        let degFactor = getDegradationFactor(cycles);
        endurProgData.push(VTH_PROG_BASE - degFactor);
        endurEraseData.push(VTH_ERASE_BASE + degFactor);

        if (labelsHistory.length > 300) {
            labelsHistory = labelsHistory.filter((_, i) => i % 2 === 0);
            vthData = vthData.filter((_, i) => i % 2 === 0);
            endurProgData = endurProgData.filter((_, i) => i % 2 === 0);
            endurEraseData = endurEraseData.filter((_, i) => i % 2 === 0);
        }
    }

    // Update DOM
    if (!isMass) {
        elCycles.innerText = cycles.toLocaleString();
        elVth.innerText = vth.toFixed(2);
        elCharge.innerText = fgCharge.toFixed(0);
        elHealth.innerText = health.toFixed(1);
        
        vthChart.update();
        enduranceChart.update();
        updateHistogram();

        // Check if unreadable
        if (health < 30) {
            elState.innerText = 'ERROR / UNSTABLE';
            elState.className = 'metric-value state-error';
        }
        
        setTimeout(() => {
            voltageIndicator.classList.remove('active');
            isAnimating = false;
            toggleButtonsState(false);
        }, 800);
    }
}

// Mass Test Runner
async function runEnduranceTest(count) {
    if (isAnimating) return;
    isAnimating = true;
    toggleButtonsState(true);
    
    const progressContainer = document.getElementById('progressContainer');
    const progressFill = document.getElementById('progressFill');
    const progressText = document.getElementById('progressText');
    
    progressContainer.classList.remove('hidden');
    progressFill.style.width = '0%';
    progressText.innerText = '0%';
    
    let batchSize = Math.max(1, Math.floor(count / 100)); // Update UI 100 times during loop
    
    for (let i = 0; i < count; i++) {
        await performOperation('program', true);
        await performOperation('erase', true);
        
        if (i % batchSize === 0 || i === count - 1) {
            let pct = Math.floor(((i + 1) / count) * 100);
            progressFill.style.width = `${pct}%`;
            progressText.innerText = `${pct}%`;
            
            elCycles.innerText = cycles.toLocaleString();
            elVth.innerText = vth.toFixed(2);
            elHealth.innerText = health.toFixed(1);
            
            // Fast chart update without animation
            vthChart.update('none'); 
            enduranceChart.update('none');
            
            // Allow UI thread to render
            await new Promise(resolve => setTimeout(resolve, 0));
        }
    }
    
    progressContainer.classList.add('hidden');
    
    // Final chart update with animation
    vthChart.update();
    enduranceChart.update();
    updateHistogram();
    
    isAnimating = false;
    toggleButtonsState(false);
}

// Event Listeners
btnProgram.addEventListener('click', () => performOperation('program'));
btnErase.addEventListener('click', () => performOperation('erase'));

btnRead.addEventListener('click', () => {
    if (isAnimating) return;
    isAnimating = true;
    toggleButtonsState(true);
    
    voltageIndicator.innerText = "3.3V (Read)";
    voltageIndicator.classList.add('active');
    
    // Read failure physics
    let degFactor = getDegradationFactor(cycles);
    let vth_e = VTH_ERASE_BASE + degFactor;
    let vth_p = VTH_PROG_BASE - degFactor;
    
    if (vth_p - vth_e < 0.5) {
        elState.innerText = 'BIT ERROR (Unreadable)';
        elState.className = 'metric-value state-error';
    } else {
        elState.innerText = isProgrammed ? '0 (PROGRAMMED)' : '1 (ERASED)';
    }

    setTimeout(() => {
        voltageIndicator.classList.remove('active');
        isAnimating = false;
        toggleButtonsState(false);
    }, 800);
});

btnTest100.addEventListener('click', () => runEnduranceTest(100));
btnTest1k.addEventListener('click', () => runEnduranceTest(1000));
btnTest10k.addEventListener('click', () => runEnduranceTest(10000));

btnReset.addEventListener('click', () => {
    if(isAnimating) return;
    
    cycles = 0;
    vth = 1.5;
    blockVth = Array.from({length: BLOCK_SIZE}, () => 1.5 + (Math.random() * 0.1 - 0.05));
    fgCharge = 0;
    health = 100.0;
    isProgrammed = false;
    
    labelsHistory = [0];
    vthData = [1.5];
    endurProgData = [4.0];
    endurEraseData = [1.5];
    
    elCycles.innerText = '0';
    elVth.innerText = '1.50';
    elCharge.innerText = '0';
    elHealth.innerText = '100.0';
    elState.innerText = 'ERASED';
    elState.className = 'metric-value state-erased';
    
    fgElement.classList.remove('programmed');
    errorWarning.classList.add('hidden');
    
    vthChart.data.labels = labelsHistory;
    vthChart.data.datasets[0].data = vthData;
    vthChart.update();
    
    enduranceChart.data.labels = labelsHistory;
    enduranceChart.data.datasets[0].data = endurProgData;
    enduranceChart.data.datasets[1].data = endurEraseData;
    enduranceChart.update();
    
    chargeChart.data.labels = [];
    chargeChart.data.datasets[0].data = [];
    chargeChart.update();
    
    updateHistogram();
});
