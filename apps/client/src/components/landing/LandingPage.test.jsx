import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { LandingPage } from './LandingPage';

function renderLanding() {
  return render(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>
  );
}

describe('LandingPage (Blossom Storybook — Photographer Desk Spread)', () => {
  it('renders semantic landmarks, the h1 heading, and auth links', () => {
    renderLanding();

    expect(screen.getByRole('navigation', { name: 'Primary sections' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'PhotoStudio' })).toBeInTheDocument();

    // Exactly one link named "start free" pointing to /sign-up (also asserted by App.test.jsx).
    const startFreeLinks = screen.getAllByRole('link', { name: 'start free' });
    expect(startFreeLinks).toHaveLength(1);
    expect(startFreeLinks[0]).toHaveAttribute('href', '/sign-up');

    const signInLinks = screen.getAllByRole('link', { name: /sign in/i });
    expect(signInLinks.length).toBeGreaterThan(0);
    signInLinks.forEach((link) => expect(link).toHaveAttribute('href', '/sign-in'));
  });

  it('renders all 4 core feature cards without interactive checkboxes', () => {
    renderLanding();

    expect(screen.getByRole('heading', { level: 3, name: 'private vault' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'albums' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'photo booth & meme challenge' })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'studio editor' })).toBeInTheDocument();

    expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  });

  it('switches the Studio Editor before/after preview via aria-pressed buttons', () => {
    renderLanding();

    const beforeBtn = screen.getByRole('button', { name: 'before' });
    const afterBtn = screen.getByRole('button', { name: 'after' });

    expect(afterBtn).toHaveAttribute('aria-pressed', 'true');
    expect(beforeBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(beforeBtn);

    expect(beforeBtn).toHaveAttribute('aria-pressed', 'true');
    expect(afterBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(afterBtn);

    expect(afterBtn).toHaveAttribute('aria-pressed', 'true');
    expect(beforeBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it('exposes the 5 GB storage breakdown without forbidden unbuilt feature copy', () => {
    const { container } = renderLanding();

    const meter = screen.getByRole('img', { name: /5 GB storage breakdown/i });
    expect(meter).toBeInTheDocument();
    expect(screen.getByText(/400px thumbnails · never counted/i)).toBeInTheDocument();

    // Forbidden copy: share links (Phase 7D), PINs, or any mention of AI.
    expect(container.textContent).not.toMatch(/share ?link|\bAI\b|PIN/);
  });
});
