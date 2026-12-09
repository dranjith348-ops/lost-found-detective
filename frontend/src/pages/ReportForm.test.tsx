import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ReportForm, { validate } from './ReportForm';
import { ToastProvider } from '../components/Toast';
import { MatchCard } from './Dashboard';
import type { Match } from '../lib/api';

vi.mock('../lib/api', async (orig) => ({ ...(await orig<typeof import('../lib/api')>()), api: vi.fn() }));

describe('validate', () => {
  const ok = { title: 'Wallet', description: 'Black leather wallet', when: '2026-12-01T10:00' };
  it('accepts valid input', () => expect(validate(ok, null)).toEqual({}));
  it('flags short fields and future dates', () => {
    const e = validate({ title: 'a', description: 'short', when: '2999-01-01T00:00' }, null);
    expect(e.title && e.description && e.when).toBeTruthy();
  });
  it('rejects wrong image types and sizes', () => {
    expect(validate(ok, new File(['x'], 'a.gif', { type: 'image/gif' })).image).toMatch(/JPEG/);
    const big = new File([new Uint8Array(6 * 1024 * 1024)], 'a.png', { type: 'image/png' });
    expect(validate(ok, big).image).toMatch(/5 MB/);
  });
});

describe('ReportForm', () => {
  it('shows accessible validation errors on empty submit', async () => {
    render(
      <MemoryRouter initialEntries={['/report/lost']}>
        <ToastProvider><Routes><Route path="report/:kind" element={<ReportForm />} /></Routes></ToastProvider>
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('button', { name: /submit report/i }));
    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
    expect(screen.getByRole('heading', { name: /lost item/i })).toBeInTheDocument();
  });
});

describe('MatchCard', () => {
  const match: Match = {
    id: 'm1', score: 82.4, status: 'suggested', explanation: 'Same brand and color.',
    matching_attributes: ['Brand: fossil'], conflicting_details: ['Color differs (black vs brown)'],
    breakdown: { image: 70, description: 80, attributes: 90, time: 95, location: 100 },
    lost: { id: 'l', title: 'Wallet', campus_location: 'Main Library', owner_id: 'u1' },
    found: { id: 'f', title: 'Found wallet', campus_location: 'Cafeteria' },
    verification_questions: [{ id: 'q1', question: 'What is inside?' }],
  };
  it('shows score, matching and conflicting details', () => {
    render(<ToastProvider><MatchCard match={match} canAnswer onAnswered={() => {}} /></ToastProvider>);
    expect(screen.getByLabelText(/match score 82.4/i)).toBeInTheDocument();
    expect(screen.getByText('Brand: fossil')).toBeInTheDocument();
    expect(screen.getByText(/color differs/i)).toBeInTheDocument();
  });
  it('requires an answer before submitting', async () => {
    render(<ToastProvider><MatchCard match={match} canAnswer onAnswered={() => {}} /></ToastProvider>);
    const btn = screen.getByRole('button', { name: /submit answers/i });
    expect(btn).toBeDisabled();
    await userEvent.type(screen.getByLabelText('What is inside?'), 'A library card');
    expect(btn).toBeEnabled();
  });
});
