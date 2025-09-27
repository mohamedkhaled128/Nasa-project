// ==================== Header Scroll Effect ====================
window.addEventListener('scroll', () => {
    const header = document.getElementById('header');
    if (window.scrollY > 50) {
        header.classList.add('scrolled');
    } else {
        header.classList.remove('scrolled');
    }
});

// ==================== Stats Counter Animation ====================
function animateCounter(element) {
    const target = parseInt(element.getAttribute('data-target'));
    const duration = 2000;
    const increment = target / (duration / 16);
    let current = 0;

    const updateCounter = () => {
        current += increment;
        if (current < target) {
            element.textContent = Math.floor(current) + '+';
            requestAnimationFrame(updateCounter);
        } else {
            element.textContent = target + '+';
        }
    };

    updateCounter();
}

// ==================== Intersection Observer for Stats ====================
const observerOptions = {
    threshold: 0.5,
    rootMargin: '0px'
};

const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            const statValues = entry.target.querySelectorAll('.stat-value');
            statValues.forEach(value => {
                animateCounter(value);
            });
            observer.unobserve(entry.target);
        }
    });
}, observerOptions);

// ==================== Navigation Active State ====================
document.querySelectorAll('.nav-link').forEach(link => {
    link.addEventListener('click', function(e) {
        // don't prevent default here to allow anchors to work;
        // smooth scroll handler below will handle behavior
        document.querySelectorAll('.nav-link').forEach(l => {
            l.classList.remove('active');
            l.removeAttribute('aria-current');
        });
        this.classList.add('active');
        this.setAttribute('aria-current', 'page');

        // Close mobile menu after selecting a link
        const headerEl = document.getElementById('header');
        const btn = document.querySelector('.mobile-menu-btn');
        if (headerEl && headerEl.classList.contains('menu-open')) {
            headerEl.classList.remove('menu-open');
            if (btn) btn.setAttribute('aria-expanded', 'false');
        }
    });
});

// ==================== CTA Button Click Effect (ripple) ====================
document.addEventListener('click', function(e) {
    const button = e.target.closest('.cta-button');
    if (!button) return;

    const rect = button.getBoundingClientRect();
    const ripple = document.createElement('span');
    const size = Math.max(rect.width, rect.height);
    const x = e.clientX - rect.left - size / 2;
    const y = e.clientY - rect.top - size / 2;

    ripple.style.width = ripple.style.height = size + 'px';
    ripple.style.left = x + 'px';
    ripple.style.top = y + 'px';
    ripple.style.position = 'absolute';
    ripple.style.borderRadius = '50%';
    ripple.style.background = 'rgba(255, 255, 255, 0.5)';
    ripple.style.transform = 'scale(0)';
    ripple.style.pointerEvents = 'none';
    ripple.style.animation = 'ripple 0.6s ease-out';

    button.appendChild(ripple);

    setTimeout(() => {
        ripple.remove();
    }, 600);
});

// ==================== Initialize ====================
document.addEventListener('DOMContentLoaded', () => {
    // Observe stats section
    const statsSection = document.querySelector('.stats-section');
    if (statsSection) {
        observer.observe(statsSection);
    }

    // Smooth Scroll for anchors
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
        anchor.addEventListener('click', function (e) {
            e.preventDefault();
            const target = document.querySelector(this.getAttribute('href'));
            if (target) {
                target.scrollIntoView({
                    behavior: 'smooth',
                    block: 'start'
                });
            }
        });
    });

    // Mobile Menu Toggle
    const mobileMenuBtn = document.querySelector('.mobile-menu-btn');
    const headerEl = document.getElementById('header');
    if (mobileMenuBtn && headerEl) {
        mobileMenuBtn.addEventListener('click', () => {
            const isOpen = headerEl.classList.toggle('menu-open');
            mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
        });
    }

    // Close menu on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && headerEl && headerEl.classList.contains('menu-open')) {
            headerEl.classList.remove('menu-open');
            if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
        }
    });

    // Close menu when resizing to desktop
    window.addEventListener('resize', () => {
        if (window.innerWidth > 768 && headerEl && headerEl.classList.contains('menu-open')) {
            headerEl.classList.remove('menu-open');
            if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
        }
    });

    // Page Visibility API - pause/resume animations
    document.addEventListener('visibilitychange', () => {
        const paused = document.hidden;
        document.querySelectorAll('.floating-logo').forEach(el => {
            el.style.animationPlayState = paused ? 'paused' : 'running';
        });
    });
});

// ==================== Performance Optimization (scroll tick) ====================
let ticking = false;
function requestTick() {
    if (!ticking) {
        window.requestAnimationFrame(updateElements);
        ticking = true;
    }
}
function updateElements() {
    ticking = false;
    // Add any scroll-based animations here
}
window.addEventListener('scroll', requestTick);
