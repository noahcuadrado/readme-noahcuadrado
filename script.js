// Essay storage and management
class EssayManager {
    constructor() {
        this.essays = [];
        this.currentEssay = null;
        this.currentLineIndex = 0;
        this.lines = [];
        this.lineElements = [];
    }

    addEssay(title, content) {
        const essay = {
            id: Date.now(),
            title: title,
            content: content,
            date: new Date().toISOString(),
            excerpt: content.substring(0, 150) + '...'
        };
        this.essays.push(essay);
        return essay;
    }

    getEssay(id) {
        return this.essays.find(essay => essay.id === parseInt(id));
    }
}

// Initialize essay manager
const essayManager = new EssayManager();

// DOM elements
const homePage = document.getElementById('home-page');
const readingPage = document.getElementById('reading-page');
const essaysGrid = document.getElementById('essays-grid');
const essayContent = document.getElementById('essay-content');
const backButton = document.getElementById('back-button');

function prepareEssayLines(markdownContent) {
    if (!markdownContent) {
        return [];
    }

    const blockSegments = markdownContent
        .split(/\r?\n\s*\r?\n/g)
        .map(segment => segment.trim())
        .filter(Boolean);

    if (blockSegments.length) {
        return blockSegments;
    }

    return markdownContent
        .split(/\r?\n/g)
        .map(line => line.trim())
        .filter(Boolean);
}

essayContent.addEventListener('click', (event) => {
    if (!readingPage.classList.contains('active')) return;
    const lineEl = event.target.closest('.essay-line');
    if (!lineEl) return;
    const targetIndex = Number(lineEl.dataset.lineIndex);
    if (!Number.isNaN(targetIndex)) {
        setCurrentLine(targetIndex);
    }
});

// Render essays grid
function renderEssays() {
    if (essayManager.essays.length === 0) {
        essaysGrid.innerHTML = `
            <div class="empty-state">
                <h3>No essays yet</h3>
                <p>Add some .md files to get started</p>
            </div>
        `;
        return;
    }

    essaysGrid.innerHTML = essayManager.essays.map(essay => {
        // Convert markdown excerpt to HTML and strip tags for preview
        const htmlContent = marked.parse(essay.excerpt);
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = htmlContent;
        const plainText = tempDiv.textContent || tempDiv.innerText || '';
        
        return `
            <div class="essay-thumbnail" data-id="${essay.id}">
                <h3>${essay.title}</h3>
                <p>${plainText}</p>
                <div class="essay-date">${new Date(essay.date).toLocaleDateString()}</div>
            </div>
        `;
    }).join('');

    // Add click listeners to thumbnails
    document.querySelectorAll('.essay-thumbnail').forEach(thumbnail => {
        thumbnail.addEventListener('click', () => {
            const essayId = thumbnail.dataset.id;
            openEssay(essayId);
        });
    });
}

// Reading mode functionality
function openEssay(essayId) {
    const essay = essayManager.getEssay(essayId);
    if (!essay) return;

    essayManager.currentEssay = essay;
    essayManager.currentLineIndex = 0;

    const preparedLines = prepareEssayLines(essay.content);
    essayManager.lines = preparedLines.length ? preparedLines : [essay.content.trim()].filter(Boolean);
    essayManager.lineElements = [];

    renderEssayContent();
    showReadingPage();
}

function renderEssayContent() {
    if (!essayManager.lines.length) {
        essayContent.innerHTML = '';
        essayManager.lineElements = [];
        return;
    }

    const content = essayManager.lines.map((line, index) => {
        const lineHtml = marked.parse(line);
        return `<div class="essay-line" data-line-index="${index}">${lineHtml}</div>`;
    }).join('');

    essayContent.innerHTML = content;
    essayManager.lineElements = Array.from(essayContent.querySelectorAll('.essay-line'));
    setCurrentLine(essayManager.currentLineIndex, { force: true, skipScroll: true, immediate: true });
}

function showReadingPage() {
    homePage.classList.remove('active');
    readingPage.classList.add('active');

    document.body.style.overflow = 'hidden';
    essayContent.scrollTop = 0;
    pointerState.active = false;
    pointerState.accumulated = 0;
    pointerState.pointerId = null;

    window.addEventListener('wheel', handleScrollHijack, { passive: false });
    window.addEventListener('keydown', handleKeyNavigation);
    essayContent.addEventListener('pointerdown', handlePointerDown);
    essayContent.addEventListener('pointermove', handlePointerMove);
    essayContent.addEventListener('pointerup', handlePointerUp);
    essayContent.addEventListener('pointercancel', handlePointerUp);
    essayContent.addEventListener('pointerleave', handlePointerUp);
}

function showHomePage() {
    readingPage.classList.remove('active');
    homePage.classList.add('active');

    document.body.style.overflow = '';

    window.removeEventListener('wheel', handleScrollHijack);
    window.removeEventListener('keydown', handleKeyNavigation);
    essayContent.removeEventListener('pointerdown', handlePointerDown);
    essayContent.removeEventListener('pointermove', handlePointerMove);
    essayContent.removeEventListener('pointerup', handlePointerUp);
    essayContent.removeEventListener('pointercancel', handlePointerUp);
    essayContent.removeEventListener('pointerleave', handlePointerUp);

    if (pointerState.pointerId !== null && typeof essayContent.releasePointerCapture === 'function') {
        try {
            essayContent.releasePointerCapture(pointerState.pointerId);
        } catch (error) {
            // Ignore release errors
        }
    }

    pointerState.active = false;
    pointerState.accumulated = 0;
    pointerState.pointerId = null;
    essayContent.scrollTop = 0;

    essayManager.currentLineIndex = 0;
    essayManager.currentEssay = null;
    essayManager.lines = [];
    essayManager.lineElements = [];
    essayContent.innerHTML = '';
}

let lastScrollTime = 0;
const scrollCooldown = 350; // milliseconds between scroll actions

const dragThreshold = 50; // pixels required to trigger a line change via drag
const pointerState = {
    active: false,
    lastY: 0,
    accumulated: 0,
    pointerId: null
};

const endOfEssayDelay = 500;

function handleScrollHijack(e) {
    if (!readingPage.classList.contains('active') || !essayManager.lines.length) return;
    e.preventDefault();

    const currentTime = Date.now();
    if (currentTime - lastScrollTime < scrollCooldown) {
        return;
    }
    lastScrollTime = currentTime;

    const delta = e.deltaY;

    if (delta > 0) {
        stepLine(1);
    } else if (delta < 0) {
        stepLine(-1);
    }
}

function handleKeyNavigation(e) {
    if (!readingPage.classList.contains('active')) return;

    if (e.key === 'ArrowDown' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        stepLine(1);
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        stepLine(-1);
    }
}

function setCurrentLine(index, options = {}) {
    if (!essayManager.lineElements.length) return;

    const { force = false, skipScroll = false, immediate = false } = options;
    const maxIndex = essayManager.lineElements.length - 1;
    const clampedIndex = Math.max(0, Math.min(index, maxIndex));

    if (!force && clampedIndex === essayManager.currentLineIndex) {
        if (!skipScroll) {
            scrollLineIntoCenter(essayManager.lineElements[clampedIndex], immediate);
        }
        return;
    }

    essayManager.currentLineIndex = clampedIndex;
    essayContent.setAttribute('data-active-line', String(clampedIndex));

    essayManager.lineElements.forEach((lineEl, idx) => {
        lineEl.classList.remove('current', 'read', 'upcoming');
        if (idx < clampedIndex) {
            lineEl.classList.add('read');
        } else if (idx === clampedIndex) {
            lineEl.classList.add('current');
        } else {
            lineEl.classList.add('upcoming');
        }
    });

    const activeLine = essayManager.lineElements[clampedIndex];
    if (!activeLine) {
        return;
    }

    if (!skipScroll) {
        scrollLineIntoCenter(activeLine, immediate);
    }
    animateCurrentLine(activeLine);
}

function stepLine(direction, options = {}) {
   if (!essayManager.lines.length) return false;
   
   const targetIndex = essayManager.currentLineIndex + direction;
   
   if (targetIndex < 0) {
       setCurrentLine(0, options);
       return true;
   }
   
   if (targetIndex > essayManager.lines.length - 1) {
       handleEndOfEssay();
       return false;
   }
   
   setCurrentLine(targetIndex, options);
   return true;
}

function handleEndOfEssay() {
   setTimeout(() => {
       if (readingPage.classList.contains('active')) {
           showHomePage();
       }
   }, endOfEssayDelay);
}

function scrollLineIntoCenter(lineElement, immediate = false) {
    if (!lineElement) return;

    const container = essayContent;
    const containerHeight = container.clientHeight;
    const lineOffset = lineElement.offsetTop;
    const lineHeight = lineElement.offsetHeight;

    const rawTarget = lineOffset - (containerHeight / 2) + (lineHeight / 2);
    const maxScrollTop = Math.max(container.scrollHeight - containerHeight, 0);
    const targetScrollTop = Math.min(Math.max(rawTarget, 0), maxScrollTop);

    if (immediate) {
        container.scrollTop = targetScrollTop;
        return;
    }

    container.scrollTo({
        top: targetScrollTop,
        behavior: 'smooth'
    });
}

function animateCurrentLine(lineElement) {
    if (!lineElement) return;
    lineElement.style.animation = 'none';
    requestAnimationFrame(() => {
        lineElement.style.animation = '';
    });
}

function handlePointerDown(e) {
    if (!readingPage.classList.contains('active')) return;
    pointerState.active = true;
    pointerState.lastY = e.clientY;
    pointerState.accumulated = 0;
    pointerState.pointerId = e.pointerId ?? null;

    if (pointerState.pointerId !== null && typeof essayContent.setPointerCapture === 'function') {
        try {
            essayContent.setPointerCapture(pointerState.pointerId);
        } catch (error) {
            // Ignore capture errors
        }
    }
}

function handlePointerMove(e) {
    if (!pointerState.active) return;
    const currentY = e.clientY;
    if (typeof currentY !== 'number') return;

    e.preventDefault();

    const delta = pointerState.lastY - currentY;
    pointerState.accumulated += delta;
    pointerState.lastY = currentY;

    if (Math.abs(pointerState.accumulated) >= dragThreshold) {
        const direction = pointerState.accumulated > 0 ? 1 : -1;
        stepLine(direction);
        pointerState.accumulated = 0;
    }
}

function handlePointerUp() {
    if (pointerState.pointerId !== null && typeof essayContent.releasePointerCapture === 'function') {
        try {
            essayContent.releasePointerCapture(pointerState.pointerId);
        } catch (error) {
            // Ignore release errors
        }
    }

    pointerState.active = false;
    pointerState.accumulated = 0;
    pointerState.pointerId = null;
}

// Back button functionality
backButton.addEventListener('click', showHomePage);

// List of essay files to load - add your .md filenames here
const ESSAY_FILES = [
    'sample-essay.md'
];

// Load essays from files
async function loadEssaysFromFiles() {
    for (const filename of ESSAY_FILES) {
        try {
            const response = await fetch(filename);
            if (response.ok) {
                const content = await response.text();
                // Extract title from filename (remove .md extension)
                const title = filename.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
                // Capitalize first letter of each word
                const formattedTitle = title.replace(/\b\w/g, l => l.toUpperCase());
                essayManager.addEssay(formattedTitle, content);
            }
        } catch (error) {
            console.log(`Could not load ${filename}:`, error);
        }
    }
    
    renderEssays();
}

// Initialize the app
document.addEventListener('DOMContentLoaded', () => {
    loadEssaysFromFiles();
});