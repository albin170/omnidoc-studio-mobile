import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuronAssistantPanel } from '../components/AuronAssistantPanel';
import { AuronEmblem, AuronIntroSection, AuronWordmark, SoulframeMark } from '../components/AuronBrand';
import { envManager } from '../config/env';
import { getAuronStatus, resolveAuronApiBase, runAuronTask } from '../services/auronService';
import { AURON_BRAND } from '../services/brandConfig';
import { classifyDevice } from '../services/deviceService';

describe('AURON Brand, Multi-Device Adaptation & Assistant Panel', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exposes official AURON brand identity and renders brand components cleanly', () => {
    expect(AURON_BRAND.techName).toBe('AURON');
    expect(AURON_BRAND.developer).toBe('soulframe.origin');

    render(
      <div>
        <AuronEmblem size={32} />
        <AuronWordmark height={20} />
        <SoulframeMark size={14} showPrefix />
        <AuronIntroSection variant="compact" />
      </div>
    );

    expect(screen.getAllByLabelText('AURON emblem').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('soulframe.origin').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Beyond Documents. Beyond Limits.')).toBeTruthy();
  });

  it('classifies mobile, tablet, laptop, desktop, and compact height viewports accurately', () => {
    expect(classifyDevice(390, 844)).toEqual({ deviceClass: 'mobile', isCompactHeight: false });
    expect(classifyDevice(820, 1180)).toEqual({ deviceClass: 'tablet', isCompactHeight: false });
    expect(classifyDevice(1280, 720)).toEqual({ deviceClass: 'laptop', isCompactHeight: true });
    expect(classifyDevice(1920, 1080)).toEqual({ deviceClass: 'desktop', isCompactHeight: false });
  });

  it('resolves AURON API base, checks status, runs analyze task, and handles 401 cleanly', async () => {
    await envManager.setConfiguration('production', 'https://omnidoc-studio-jet.vercel.app/api/v1');
    expect(resolveAuronApiBase()).toBe('https://omnidoc-studio-jet.vercel.app/api/v1/auron');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            service: 'AURON',
            developer: 'soulframe.origin',
            strategy: 'hybrid',
            active_model: 'auron-local',
            remote_inference_enabled: false,
            availability: 'local_fallback',
            commercial_safe_models: [],
            blocked_non_commercial_models: [],
            training_data_isolation: 'isolated',
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            model: 'auron-local',
            task: 'analyze',
            status: 'completed',
            availability: 'local_fallback',
            fallback_used: true,
            result: { summary: '3 clauses found' },
            sources: [{ page: 1, section: 'Overview', excerpt: 'Clause 1' }],
            warnings: [],
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Unauthorized' }), { status: 401 }));

    const status = await getAuronStatus();
    expect(status.service).toBe('AURON');

    const analyzed = await runAuronTask('analyze', { text: 'Sample clause content' });
    expect(analyzed.task).toBe('analyze');
    expect(analyzed.sources[0].page).toBe(1);
    expect(String(fetchSpy.mock.calls[1]?.[0])).toBe('https://omnidoc-studio-jet.vercel.app/api/v1/auron/analyze');

    await expect(runAuronTask('summarize', { text: 'abc' })).rejects.toThrow(/Please sign in/i);
  });

  it('renders AuronAssistantPanel actions, invokes backend, displays sources, and applies reviewed text', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            service: 'AURON',
            developer: 'soulframe.origin',
            strategy: 'hybrid',
            active_model: 'auron-local',
            remote_inference_enabled: false,
            availability: 'local_fallback',
            commercial_safe_models: [],
            blocked_non_commercial_models: [],
            training_data_isolation: 'isolated',
          }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            model: 'auron-local',
            task: 'correct',
            status: 'completed',
            availability: 'local_fallback',
            fallback_used: true,
            result: { corrected_text: 'Polished document text.' },
            sources: [{ page: 2, section: 'Body' }],
            warnings: [],
          }),
          { status: 200 }
        )
      );

    const onApply = vi.fn();
    render(
      <AuronAssistantPanel
        studio="word"
        documentTitle="Proposal.docx"
        isOpen
        onClose={vi.fn()}
        getDocumentText={() => 'Draft documnt text.'}
        onApplyReviewedText={onApply}
      />
    );

    expect(screen.getByText('AURON Document Assistant')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Grammar suggestions' }));

    await waitFor(() => {
      expect(screen.getByText(/Polished document text\./)).toBeTruthy();
      expect(screen.getByText('p.2 · Body')).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Review & Apply Suggested Version/i }));
    expect(onApply).toHaveBeenCalledWith('Polished document text.');
  });
});
