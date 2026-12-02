import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, ArrowRight, MapPin, ChevronUp, ChevronDown } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

const HERO_SLIDES = [
  {
    id: 'bay',
    image: 'https://images.unsplash.com/photo-1552465011-b4e21bf6e79a?auto=format&fit=crop&w=1920&q=85',
    locationKey: 'hero.loc_bay',
  },
  {
    id: 'danang',
    image: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=1920&q=85',
    locationKey: 'hero.loc_danang',
  },
  {
    id: 'heritage',
    image: 'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=1920&q=85',
    locationKey: 'hero.loc_heritage',
  },
];

const QUICK_CHIPS = [
  { labelKey: 'hero.chip_visa', to: '/categories/visa-legal' },
  { labelKey: 'hero.chip_tour', to: '/services?type=tour' },
  { labelKey: 'hero.chip_house', to: '/services?type=house' },
  { labelKey: 'hero.chip_sim', to: '/services?type=sim' },
];

export default function HeroBanner({ onSearch }) {
  const { t } = useTranslation();
  const [keyword, setKeyword] = useState('');
  const [activeSlide, setActiveSlide] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const navigate = useNavigate();

  const heroRef = useRef(null);
  const rafRef = useRef(null);
  const pointerStartXRef = useRef(null);

  const isPaused = isHovered || isInputFocused;

  const goNextSlide = useCallback(() => {
    setActiveSlide((prev) => (prev + 1) % HERO_SLIDES.length);
  }, []);

  const goPrevSlide = useCallback(() => {
    setActiveSlide((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  }, []);

  useEffect(() => {
    if (isPaused) return undefined;
    const timer = setInterval(goNextSlide, 6000);
    return () => clearInterval(timer);
  }, [isPaused, activeSlide, goNextSlide]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleMouseMove = (e) => {
    const el = heroRef.current;
    if (!el) return;
    const clientX = e.clientX;
    const clientY = e.clientY;

    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const relX = (clientX - rect.left) / rect.width;
      const relY = (clientY - rect.top) / rect.height;
      const nx = (relX * 2 - 1).toFixed(3);
      const ny = (relY * 2 - 1).toFixed(3);

      el.style.setProperty('--parallax-x', nx);
      el.style.setProperty('--parallax-y', ny);
      el.style.setProperty('--spotlight-x', `${(relX * 100).toFixed(1)}%`);
      el.style.setProperty('--spotlight-y', `${(relY * 100).toFixed(1)}%`);
    });
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    const el = heroRef.current;
    if (!el) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    el.style.setProperty('--parallax-x', '0');
    el.style.setProperty('--parallax-y', '0');
  };

  const handlePointerDown = (e) => {
    if (e.target.closest('input, button, a, form')) return;
    pointerStartXRef.current = e.clientX;
  };

  const handlePointerUp = (e) => {
    if (pointerStartXRef.current === null) return;
    const deltaX = e.clientX - pointerStartXRef.current;
    pointerStartXRef.current = null;
    if (Math.abs(deltaX) > 50) {
      if (deltaX < 0) goNextSlide();
      else goPrevSlide();
    }
  };

  const handleKeyDown = (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowRight') goNextSlide();
    if (e.key === 'ArrowLeft') goPrevSlide();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (keyword.trim()) {
      if (onSearch) {
        onSearch(keyword.trim());
      } else {
        navigate(`/categories?search=${encodeURIComponent(keyword.trim())}`);
      }
    }
  };

  const currentSlide = HERO_SLIDES[activeSlide];

  return (
    <section
      ref={heroRef}
      className="wt-hero"
      data-paused={isPaused ? 'true' : 'false'}
      onMouseEnter={() => setIsHovered(true)}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onKeyDown={handleKeyDown}
      tabIndex={-1}
    >
      {HERO_SLIDES.map((slide, idx) => (
        <div
          key={slide.id}
          className={`wt-hero-slide ${idx === activeSlide ? 'active' : ''}`}
          style={{ backgroundImage: `url('${slide.image}')` }}
          aria-hidden={idx !== activeSlide}
        />
      ))}
      <div className="wt-hero-scrim" />
      <div className="wt-hero-spotlight" />

      <div className="container">
        <div className="wt-hero-inner">
          <div key={currentSlide.id} className="wt-hero-slide-copy">
            <div className="wt-hero-location-pill">
              <MapPin size={14} style={{ color: '#7dd3fc' }} />
              <span>{t(currentSlide.locationKey)}</span>
            </div>

            <h1 className="wt-hero-title">
              {t('hero.title_part1')}{' '}
              <strong>{t('hero.title_part2')}</strong>
            </h1>

            <p className="wt-hero-desc">{t('hero.desc')}</p>
          </div>

          <div className="search-bar-wrap">
            <form onSubmit={handleSubmit} className="search-bar">
              <Search size={20} style={{ color: 'var(--primary)', marginLeft: '0.2rem', flexShrink: 0 }} />
              <input
                type="text"
                value={keyword}
                onFocus={() => setIsInputFocused(true)}
                onBlur={() => setIsInputFocused(false)}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={t('hero.search_placeholder')}
              />
              <button
                type="submit"
                className="btn btn-primary"
                style={{ padding: '0.55rem 1.2rem', borderRadius: 'var(--radius-sm)' }}
              >
                <span>{t('hero.search_btn')}</span>
                <ArrowRight size={16} />
              </button>
            </form>

            <div className="wt-hero-chips" aria-label="Quick access">
              {QUICK_CHIPS.map((chip) => (
                <Link key={chip.to} to={chip.to} className="wt-hero-chip">
                  {t(chip.labelKey)}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right-edge Interactive Controls & Progress Bars */}
      <div className="wt-hero-controls">
        <button
          type="button"
          className="wt-hero-arrow"
          onClick={goPrevSlide}
          aria-label={t('hero.prev_slide')}
          title={t('hero.prev_slide')}
        >
          <ChevronUp size={18} />
        </button>

        <div className="wt-hero-dots" role="tablist" aria-label="Hero slides">
          {HERO_SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={idx === activeSlide}
              aria-label={t(slide.locationKey)}
              className={`wt-hero-dot ${idx === activeSlide ? 'active' : ''}`}
              onClick={() => setActiveSlide(idx)}
            >
              {idx === activeSlide && <span key={activeSlide} className="wt-hero-dot-progress" />}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="wt-hero-arrow"
          onClick={goNextSlide}
          aria-label={t('hero.next_slide')}
          title={t('hero.next_slide')}
        >
          <ChevronDown size={18} />
        </button>
      </div>
    </section>
  );
}
