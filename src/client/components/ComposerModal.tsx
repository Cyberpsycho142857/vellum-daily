import React, { useMemo, useState } from 'react';
import {
  ArrowClockwise,
  ArrowsLeftRight,
  CaretDown,
  CaretUp,
  Check,
  Plus,
  Shuffle,
  Sparkle,
  SquareHalf,
  Trash,
  X,
} from '@phosphor-icons/react';
import {
  ALL_SHAPES,
  getMaterialLabel,
  getPigmentHex,
  SHAPE_LABELS,
  validateCustomShadowbox,
} from '../../shared/vellumEngine.ts';
import type {
  CutoutShapeId,
  PaperMaterial,
  PaperSheet,
  PigmentBit,
  RotationSteps,
} from '../../shared/types.ts';
import { playDepthReorder, playSheetTurn } from '../lib/sound.ts';
import { ShadowboxCanvas } from './ShadowboxCanvas.tsx';

type ComposerModalProps = {
  open: boolean;
  onPublish: (title: string, targetSheets: PaperSheet[]) => Promise<void>;
  onClose: () => void;
};

const MATERIAL_PRESETS: Array<{ pigment: PigmentBit; material: PaperMaterial }> = [
  { pigment: 1, material: 'vellum' },
  { pigment: 2, material: 'vellum' },
  { pigment: 4, material: 'vellum' },
  { pigment: 1, material: 'card' },
  { pigment: 2, material: 'card' },
  { pigment: 4, material: 'card' },
  { pigment: 0, material: 'cutout' },
];

const INITIAL_DRAFT: PaperSheet[] = [
  { id: 'draft-1', shape: 'offset-orb', pigment: 1, material: 'vellum', rotation: 0, flipped: false, inverted: false },
  { id: 'draft-2', shape: 'horizon-slab', pigment: 2, material: 'vellum', rotation: 0, flipped: false, inverted: false },
  { id: 'draft-3', shape: 'sail-wing', pigment: 4, material: 'card', rotation: 0, flipped: false, inverted: false },
  { id: 'draft-4', shape: 'crescent-cut', pigment: 0, material: 'cutout', rotation: 0, flipped: false, inverted: false },
];

const SAMPLE_TITLES = [
  'Sailboat at Dusk',
  'Moon Over Kyoto',
  'The Blue Viaduct',
  'Icarus in Amber',
  'Still Life in Cobalt',
  'Bauhaus Nocturne',
];

export const ComposerModal: React.FC<ComposerModalProps> = ({ open, onPublish, onClose }) => {
  const [title, setTitle] = useState('Sailboat at Dusk');
  const [sheets, setSheets] = useState<PaperSheet[]>(() => INITIAL_DRAFT.map((s) => ({ ...s })));
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [publishing, setPublishing] = useState(false);

  const validation = useMemo(() => validateCustomShadowbox(sheets), [sheets]);
  const activeSheet = sheets[selectedIdx] ?? sheets[0]!;

  if (!open) return null;

  const updateActive = (patch: Partial<PaperSheet>) => {
    playSheetTurn(600);
    setSheets((prev) => prev.map((s, idx) => (idx === selectedIdx ? { ...s, ...patch } : s)));
  };

  const moveSheet = (from: number, to: number) => {
    if (to < 0 || to >= sheets.length) return;
    playDepthReorder();
    setSheets((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item!);
      return next;
    });
    setSelectedIdx(to);
  };

  const addSheet = () => {
    if (sheets.length >= 5) return;
    playDepthReorder();
    const used = new Set(sheets.map((s) => s.shape));
    const nextShape = ALL_SHAPES.find((sh) => !used.has(sh)) ?? 'offset-orb';
    const nextId = `draft-${Date.now()}`;
    setSheets((prev) => [
      ...prev,
      {
        id: nextId,
        shape: nextShape,
        pigment: 4,
        material: 'card',
        rotation: 0,
        flipped: false,
        inverted: false,
      },
    ]);
    setSelectedIdx(sheets.length);
  };

  const removeSheet = (idx: number) => {
    if (sheets.length <= 3) return;
    playSheetTurn(420);
    setSheets((prev) => prev.filter((_, i) => i !== idx));
    setSelectedIdx((cur) => Math.max(0, Math.min(cur, sheets.length - 2)));
  };

  const handleSurprise = () => {
    playDepthReorder();
    let validDraft: PaperSheet[] | null = null;
    for (let attempt = 0; attempt < 20; attempt++) {
      const pool = [...ALL_SHAPES].sort(() => Math.random() - 0.5);
      const candidate: PaperSheet[] = [
        {
          id: 'draft-1',
          shape: pool[0]!,
          pigment: 1,
          material: 'vellum',
          rotation: Math.floor(Math.random() * 4) as RotationSteps,
          flipped: false,
          inverted: false,
        },
        {
          id: 'draft-2',
          shape: pool[1]!,
          pigment: 2,
          material: 'vellum',
          rotation: Math.floor(Math.random() * 4) as RotationSteps,
          flipped: Math.random() < 0.4,
          inverted: Math.random() < 0.45,
        },
        {
          id: 'draft-3',
          shape: pool[2]!,
          pigment: 4,
          material: 'vellum',
          rotation: Math.floor(Math.random() * 4) as RotationSteps,
          flipped: false,
          inverted: false,
        },
        {
          id: 'draft-4',
          shape: pool[3]!,
          pigment: 0,
          material: 'cutout',
          rotation: Math.floor(Math.random() * 4) as RotationSteps,
          flipped: false,
          inverted: false,
        },
      ];
      if (validateCustomShadowbox(candidate).valid) {
        validDraft = candidate;
        break;
      }
    }
    setSheets(validDraft ?? INITIAL_DRAFT.map((s) => ({ ...s })));
    setSelectedIdx(0);
    setTitle(SAMPLE_TITLES[Math.floor(Math.random() * SAMPLE_TITLES.length)]!);
  };

  const handleSubmit = async () => {
    if (!validation.valid || publishing) return;
    setPublishing(true);
    try {
      const normalized = sheets.map((s, idx) => ({ ...s, id: `sheet-${idx + 1}` }));
      await onPublish(title.trim() || 'Untitled Study', normalized);
      onClose();
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#181511]/50 p-3 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Compose Custom Community Shadowbox"
      onClick={onClose}
    >
      <div
        className="atelier-card relative max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-2xl p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="craft-btn absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full"
          aria-label="Close composer"
        >
          <X size={15} weight="bold" />
        </button>

        <div className="flex items-center gap-1.5 pr-10 text-[10.5px] font-bold tracking-[0.14em] text-[#6e665b] uppercase">
          <Sparkle size={13} weight="fill" className="shrink-0 text-[#c9952a]" />
          <span className="truncate">Reddit Atelier Creator · Publish Playable Challenge</span>
        </div>
        <h2 className="font-editorial mt-0.5 pr-10 text-2xl font-semibold text-[#1e1b18]">
          Compose a Shadowbox
        </h2>

        <div className="mt-3 grid gap-4 sm:grid-cols-[240px_1fr]">
          {/* Left: Live Shadowbox Preview + Title Input */}
          <div className="flex flex-col gap-2.5">
            <div className="mx-auto w-full max-w-[196px] sm:max-w-none">
              <ShadowboxCanvas
                sheets={sheets}
                hoveredSheetId={activeSheet.id}
                ariaLabel="Custom shadowbox live preview"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold tracking-wider text-[#6e665b] uppercase">
                Exhibition Title
              </label>
              <input
                type="text"
                maxLength={28}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Sunset Portal"
                className="mt-1 w-full rounded-lg border border-[#3a2e1e]/20 bg-[#faf6ee] px-2.5 py-1.5 text-xs font-semibold text-[#1e1b18] outline-none focus:border-[#1e1b18]"
              />
            </div>

            <div
              className={`rounded-lg border px-2.5 py-2 text-[11px] font-medium ${
                validation.valid
                  ? 'border-[#148052]/35 bg-[#148052]/10 text-[#105f3d]'
                  : 'border-[#e04231]/35 bg-[#e04231]/10 text-[#a5281a]'
              }`}
            >
              {validation.valid ? (
                <div className="flex items-center gap-1.5">
                  <Check size={13} weight="bold" />
                  <span>
                    Ready · {validation.colorsUsed} tones · Par {validation.parMoves} moves
                  </span>
                </div>
              ) : (
                <span>{validation.reason}</span>
              )}
            </div>
          </div>

          {/* Right: Sheet Stack + Shape & Material Controls */}
          <div className="flex flex-col gap-3">
            {/* Sheet Stack Selector */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10.5px] font-bold tracking-wider text-[#5a5349] uppercase">
                  Layers Back → Front ({sheets.length}/5)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSurprise}
                    className="craft-btn flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                  >
                    <Shuffle size={11} weight="bold" />
                    <span>Surprise</span>
                  </button>
                  <button
                    type="button"
                    onClick={addSheet}
                    disabled={sheets.length >= 5}
                    className="craft-btn flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold disabled:opacity-40"
                  >
                    <Plus size={11} weight="bold" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                {sheets.map((s, idx) => {
                  const sel = idx === selectedIdx;
                  return (
                    <div
                      key={s.id}
                      onClick={() => setSelectedIdx(idx)}
                      className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                        sel
                          ? 'border-[#1e1b18] bg-[#1e1b18] text-[#f6f1e6]'
                          : 'border-[#3a2e1e]/15 bg-[#faf6ee] text-[#1e1b18] hover:border-[#1e1b18]/40'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="num-tabular font-bold opacity-75">0{idx + 1}</span>
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full border ${
                            sel ? 'border-white/50' : 'border-[#1e1b18]/35'
                          }`}
                          style={{ backgroundColor: getPigmentHex(s.pigment, s.material) }}
                        />
                        <span className="truncate font-semibold">{SHAPE_LABELS[s.shape]}</span>
                        <span className="text-[10px] opacity-75">
                          {getMaterialLabel(s.pigment, s.material)}
                          {s.inverted ? ' · ◩' : ''}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveSheet(idx, idx - 1);
                          }}
                          disabled={idx === 0}
                          className="rounded p-1 hover:bg-white/15 disabled:opacity-30"
                          aria-label="Move layer back"
                        >
                          <CaretUp size={11} weight="bold" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveSheet(idx, idx + 1);
                          }}
                          disabled={idx === sheets.length - 1}
                          className="rounded p-1 hover:bg-white/15 disabled:opacity-30"
                          aria-label="Move layer forward"
                        >
                          <CaretDown size={11} weight="bold" />
                        </button>
                        {sheets.length > 3 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              removeSheet(idx);
                            }}
                            className="rounded p-1 hover:bg-[#e04231]/25"
                            aria-label="Remove layer"
                          >
                            <Trash size={11} weight="bold" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active Sheet Transform + Material Controls */}
            <div className="rounded-xl border border-[#3a2e1e]/12 bg-[#efe9dc]/65 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[10.5px] font-bold tracking-wider text-[#5a5349] uppercase">
                  Edit Sheet 0{selectedIdx + 1}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      updateActive({ rotation: ((activeSheet.rotation + 1) % 4) as RotationSteps })
                    }
                    className="craft-btn flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold"
                  >
                    <ArrowClockwise size={12} weight="bold" />
                    <span>{activeSheet.rotation * 90}°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateActive({ flipped: !activeSheet.flipped })}
                    className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                      activeSheet.flipped
                        ? 'border-[#5e2e87] bg-[#5e2e87] text-[#f6f1e6]'
                        : 'craft-btn'
                    }`}
                  >
                    <ArrowsLeftRight size={12} weight="bold" />
                    <span>Flip</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateActive({ inverted: !activeSheet.inverted })}
                    className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                      activeSheet.inverted
                        ? 'border-[#1e1b18] bg-[#1e1b18] text-[#f6f1e6]'
                        : 'craft-btn'
                    }`}
                  >
                    <SquareHalf size={12} weight="fill" />
                    <span>Window</span>
                  </button>
                </div>
              </div>

              {/* Material & Pigment Swatches */}
              <div className="mt-2 flex flex-wrap gap-1">
                {MATERIAL_PRESETS.map((preset) => {
                  const active =
                    activeSheet.pigment === preset.pigment &&
                    activeSheet.material === preset.material;
                  const hex = getPigmentHex(preset.pigment, preset.material);
                  return (
                    <button
                      key={`${preset.pigment}-${preset.material}`}
                      type="button"
                      onClick={() =>
                        updateActive({ pigment: preset.pigment, material: preset.material })
                      }
                      className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-semibold ${
                        active
                          ? 'border-[#1e1b18] bg-[#1e1b18] text-[#f6f1e6]'
                          : 'border-[#3a2e1e]/18 bg-[#faf6ee] text-[#2b2620]'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-black/20"
                        style={{ backgroundColor: hex }}
                      />
                      <span>{getMaterialLabel(preset.pigment, preset.material)}</span>
                    </button>
                  );
                })}
              </div>

              {/* Shape Picker Grid (24 Swiss/Matisse/Modernist Shapes) */}
              <div className="mt-2 grid max-h-36 grid-cols-3 gap-1 overflow-y-auto pr-0.5">
                {ALL_SHAPES.map((shape: CutoutShapeId) => (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => updateActive({ shape })}
                    className={`truncate rounded-md border px-1.5 py-1 text-left text-[10px] font-semibold ${
                      activeSheet.shape === shape
                        ? 'border-[#1e1b18] bg-[#1e1b18] text-[#f6f1e6]'
                        : 'border-[#3a2e1e]/12 bg-[#faf6ee] text-[#3a342c] hover:border-[#1e1b18]/40'
                    }`}
                  >
                    {SHAPE_LABELS[shape]}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={!validation.valid || !title.trim() || publishing}
              onClick={() => void handleSubmit()}
              className="craft-btn-ink flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold disabled:opacity-45"
            >
              <Sparkle size={15} weight="fill" />
              <span>
                {publishing
                  ? 'Publishing…'
                  : !title.trim()
                    ? 'Enter an Exhibition Title to Publish'
                    : 'Publish Challenge to Community'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
