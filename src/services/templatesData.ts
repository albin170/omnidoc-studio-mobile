import { StarterTemplateItem } from '../types';

export const STARTER_TEMPLATES: StarterTemplateItem[] = [
  {
    id: 'tpl-biz-proposal',
    title: 'Executive Business Proposal',
    category: 'Documents',
    description: 'Structured proposal with executive summary, deliverables, timeline, and budget breakdown.',
    targetWorkspace: 'docx',
    badge: 'Word DOCX',
    previewGradient: 'from-sky-600 to-blue-800',
    source: 'starter',
    payload: {
      title: 'Strategic Project Proposal & Scope',
      content: `Executive Summary
This proposal outlines the deployment strategy, system architecture, and milestone delivery for the AURON enterprise rollout.

Objectives & Deliverables
1. Unified Document Conversion Engine: Multi-format pipeline for PDF, Word, PowerPoint, and Excel sheets.
2. Privacy-First Local Processing: On-device execution for sensitive files with SHA-256 verification.
3. High-Fidelity Rendering: Crisp previews and exports across mobile, tablet, and desktop.

Cost & Budget Breakdown
• Core Software Engine: $12,500
• Custom Integrations & APIs: $6,800
• Performance Optimization & Testing: $4,200
Total Investment: $23,500

Next Steps & Authorization
Upon sign-off, Phase 1 deployment initiates within 3 business days.`,
    },
  },
  {
    id: 'tpl-resume',
    title: 'Senior Software Engineer CV',
    category: 'Documents',
    description: 'Recruiter-ready resume layout with summary, skills matrix, impact metrics, and education.',
    targetWorkspace: 'docx',
    badge: 'Word DOCX',
    previewGradient: 'from-slate-700 to-slate-950',
    source: 'starter',
    payload: {
      title: 'Alex Mercer — Senior Full-Stack Engineer',
      content: `Contact: alex.mercer@devmail.io | +1 (555) 019-2834 | San Francisco, CA | github.com/alexmercer

Professional Summary
Systems architect with 8+ years building high-throughput document pipelines, cloud applications, and mobile productivity tools.

Core Competencies
• Languages: TypeScript, JavaScript, Python, Go, SQL
• Frameworks & Tools: React, Vite, Capacitor, Tailwind CSS, Docker
• Document Engines: PDF.js, pdf-lib, OpenXML, SheetJS, OCR

Work Experience
Senior Systems Engineer | CloudDoc Inc. (2023 - Present)
• Architected a multi-format conversion cluster reducing median latency by 42%.
• Shipped client-side OCR enabling offline recognition for 500,000 active users.

Education
B.S. in Computer Science — University of California, Berkeley`,
    },
  },
  {
    id: 'tpl-meeting-minutes',
    title: 'Project Meeting Minutes',
    category: 'Documents',
    description: 'Clean meeting log capturing attendees, agenda items, decisions, and assigned action items.',
    targetWorkspace: 'docx',
    badge: 'Word DOCX',
    previewGradient: 'from-cyan-700 to-slate-900',
    source: 'starter',
    payload: {
      title: 'Weekly Product Sync — Minutes',
      content: `Date: 2027-01-02 | Location: AURON Workspace Room
Attendees: Product, Engineering, Design, QA

Agenda
1. Release readiness review
2. Mobile parity verification
3. Security audit sign-off

Decisions Made
• Ship v2.6.0 across Android APK, AAB, and web PWA.
• Keep shared FastAPI backend contracts strictly backward-compatible.

Action Items
• [Engineering] Publish signed v2.6.0 binaries & SHA-256 checksums.
• [QA] Validate all 4 layouts across Dark and Light themes.`,
    },
  },
  {
    id: 'tpl-pitch-deck',
    title: 'Startup Investor Pitch Deck',
    category: 'Presentations',
    description: '16:9 investor deck covering Problem, Solution, Market Traction, and Product Vision.',
    targetWorkspace: 'slides',
    badge: 'Slides PPTX',
    previewGradient: 'from-amber-600 to-orange-700',
    source: 'starter',
    payload: {
      title: 'AURON — Seed Round Pitch',
      slides: [
        {
          id: 'slide-1',
          title: 'Title Slide',
          bgColor: '#0B1222',
          layout: 'title',
          elements: [
            {
              id: 'el-1',
              type: 'title',
              content: 'AURON',
              x: 10,
              y: 22,
              width: 80,
              height: 22,
              fontSize: 46,
              fontColor: '#ffffff',
            },
            {
              id: 'el-2',
              type: 'text',
              content: 'Intelligent Document Technology.\nBeyond Documents. Beyond Limits.',
              x: 10,
              y: 48,
              width: 80,
              height: 28,
              fontSize: 22,
              fontColor: '#93C5FD',
            },
          ],
        },
        {
          id: 'slide-2',
          title: 'The Problem',
          bgColor: '#1E1B4B',
          layout: 'content',
          elements: [
            {
              id: 'el-3',
              type: 'title',
              content: 'Fragmented Document Tools',
              x: 8,
              y: 12,
              width: 84,
              height: 16,
              fontSize: 32,
              fontColor: '#F8FAFC',
            },
            {
              id: 'el-4',
              type: 'text',
              content: '• Users bounce between 5 converters, editors, and scanners.\n• Privacy risks from untrusted third-party converters.\n• Formatting loss moving across mobile and desktop.',
              x: 8,
              y: 34,
              width: 84,
              height: 50,
              fontSize: 18,
              fontColor: '#C7D2FE',
            },
          ],
        },
        {
          id: 'slide-3',
          title: 'The Solution',
          bgColor: '#042F2E',
          layout: 'content',
          elements: [
            {
              id: 'el-5',
              type: 'title',
              content: 'One Unified Document Suite',
              x: 8,
              y: 12,
              width: 84,
              height: 16,
              fontSize: 32,
              fontColor: '#F0FDFA',
            },
            {
              id: 'el-6',
              type: 'text',
              content: '• PDF, Word, Slides, Sheets, OCR & Conversion in one app.\n• True on-device privacy + verified cloud sync.\n• Developed by soulframe.origin.',
              x: 8,
              y: 34,
              width: 84,
              height: 50,
              fontSize: 18,
              fontColor: '#99F6E4',
            },
          ],
        },
      ],
    },
  },
  {
    id: 'tpl-qbr',
    title: 'Quarterly Business Review',
    category: 'Presentations',
    description: 'Executive QBR deck summarizing KPI highlights, milestones achieved, and next-quarter goals.',
    targetWorkspace: 'slides',
    badge: 'Slides PPTX',
    previewGradient: 'from-violet-600 to-indigo-800',
    source: 'starter',
    payload: {
      title: 'Q1 Executive Business Review',
      slides: [
        {
          id: 'qbr-1',
          title: 'Overview',
          bgColor: '#0F172A',
          layout: 'title',
          elements: [
            { id: 'qbr-e1', type: 'title', content: 'Q1 Business Review', x: 10, y: 24, width: 80, height: 22, fontSize: 40, fontColor: '#ffffff' },
            { id: 'qbr-e2', type: 'text', content: 'KPIs, Highlights & Next Quarter Roadmap', x: 10, y: 50, width: 80, height: 24, fontSize: 20, fontColor: '#94A3B8' },
          ],
        },
        {
          id: 'qbr-2',
          title: 'Key Metrics',
          bgColor: '#172554',
          layout: 'content',
          elements: [
            { id: 'qbr-e3', type: 'title', content: 'Operational Highlights', x: 8, y: 12, width: 84, height: 16, fontSize: 30, fontColor: '#F8FAFC' },
            { id: 'qbr-e4', type: 'text', content: '• Reliability: 99.9% API uptime\n• Mobile Adoption: Web + Android + iOS PWA parity\n• Security: Zero critical dependency advisories', x: 8, y: 34, width: 84, height: 50, fontSize: 18, fontColor: '#BFDBFE' },
          ],
        },
      ],
    },
  },
  {
    id: 'tpl-budget',
    title: 'Annual Budget & Cash Flow',
    category: 'Spreadsheets',
    description: 'Itemized invoice and annual budget tracker with live SUM and tax calculation formulas.',
    targetWorkspace: 'sheets',
    badge: 'Excel XLSX',
    previewGradient: 'from-emerald-600 to-teal-800',
    source: 'starter',
    payload: {
      title: 'Financial Invoice & Budget',
      data: [
        ['INVOICE #', 'INV-2027-001', '', 'DATE', '2027-01-02'],
        ['CLIENT', 'Acme Enterprises Inc.', '', 'DUE DATE', '2027-01-30'],
        ['', '', '', '', ''],
        ['ITEM #', 'DESCRIPTION', 'QTY', 'UNIT PRICE', 'TOTAL'],
        ['1', 'Cloud Architecture Audit', 1, 3500, '=C5*D5'],
        ['2', 'Security Hardening & Redaction', 3, 1200, '=C6*D6'],
        ['3', 'Mobile Parity Engineering', 40, 150, '=C7*D7'],
        ['4', 'Documentation & Release QA', 1, 1500, '=C8*D8'],
        ['', '', '', 'SUBTOTAL', '=SUM(E5:E8)'],
        ['', '', '', 'TAX (8%)', '=E9*0.08'],
        ['', '', '', 'TOTAL DUE', '=E9+E10'],
      ],
    },
  },
  {
    id: 'tpl-milestones',
    title: 'Project Milestone Tracker',
    category: 'Spreadsheets',
    description: 'Track deliverables, owners, target dates, status, and percent complete across phases.',
    targetWorkspace: 'sheets',
    badge: 'Excel XLSX',
    previewGradient: 'from-blue-600 to-emerald-700',
    source: 'starter',
    payload: {
      title: 'Project Milestone Tracker',
      data: [
        ['PHASE', 'DELIVERABLE', 'OWNER', 'STATUS', 'COMPLETE %'],
        ['Phase 1', 'Backend & API Parity', 'Platform', 'Done', 100],
        ['Phase 2', 'AI PDF & Templates Hub', 'Mobile', 'In Progress', 85],
        ['Phase 3', 'Workflows & Intelligence', 'Mobile', 'In Progress', 80],
        ['Phase 4', 'Signed APK/AAB Release', 'Release Eng', 'Pending', 40],
        ['', '', '', 'AVERAGE %', '=AVERAGE(E2:E5)'],
      ],
    },
  },
];
