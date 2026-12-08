import { fireEvent, render, screen, within } from '@testing-library/react';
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

describe('LandingPage (Blossom Storybook)', () => {
  it('renders landmarks, the hero heading, and auth links', () => {
    renderLanding();

    expect(screen.getByRole('navigation', { name: 'Primary sections' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'PhotoStudio' })).toBeInTheDocument();

    expect(screen.getByRole('link', { name: 'start free' })).toHaveAttribute('href', '/sign-up');
    const signInLinks = screen.getAllByRole('link', { name: /sign in/i });
    expect(signInLinks.length).toBeGreaterThan(0);
    signInLinks.forEach((link) => expect(link).toHaveAttribute('href', '/sign-in'));

    // Share links are Phase 7D and must not be advertised yet.
    expect(screen.queryByText(/share link/i)).not.toBeInTheDocument();
  });

  it('updates the spotlight when a feature tile is selected', () => {
    renderLanding();

    const grid = screen.getByRole('region', { name: 'Vault & Privacy features' });
    const albumsTile = within(grid).getByRole('button', { name: 'albums' });
    expect(albumsTile).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(albumsTile);

    expect(albumsTile).toHaveAttribute('aria-pressed', 'true');
    expect(document.getElementById('bl-spotlight')).toHaveTextContent(/event date/i);
  });

  it('toggles checklist rows through native checkboxes', () => {
    renderLanding();

    const quota = screen.getByRole('checkbox', { name: '5 GB quota' });
    expect(quota).not.toBeChecked();
    fireEvent.click(quota);
    expect(quota).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'GPS stripped' })).toBeChecked();
  });

  it('exposes an accessible progressbar and quota segment notes', () => {
    renderLanding();

    const meter = screen.getByRole('progressbar', { name: 'Storage ready' });
    expect(meter).toHaveAttribute('aria-valuenow', '100');
    expect(meter).toHaveAttribute('aria-valuemin', '0');
    expect(meter).toHaveAttribute('aria-valuemax', '100');

    fireEvent.click(screen.getByRole('button', { name: 'Thumbnails' }));
    expect(document.getElementById('bl-meter-note')).toHaveTextContent(/never count/i);
  });

  it('switches tiles and checklist when the second page dot is pressed', () => {
    renderLanding();

    const dot = screen.getByRole('button', { name: 'Show Create & Export' });
    fireEvent.click(dot);

    expect(dot).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('region', { name: 'Create & Export features' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '.zip export' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: '10 live filters' })).toBeChecked();
  });
});
