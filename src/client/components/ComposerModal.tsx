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
  ART_STAMP_SHAPES,
  GEOMETRIC_SHAPES,
  getCutoutSvgPath,
  getMaterialLabel,
  getPigmentHex,
  isShapeStrictlyChiral,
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

export type PublishCommunityResult = {
  ok: boolean;
  error?: string;
};

type ComposerModalProps = {
  open: boolean;
  onPublish: (title: string, targetSheets: PaperSheet[]) => Promise<PublishCommunityResult>;
  onClose: () => void;
};

type ShapeTab = 'stamps' | 'geometric';

const ART_STAMP_SET = new Set<CutoutShapeId>(ART_STAMP_SHAPES);

const BACKDROP_SHAPES: readonly CutoutShapeId[] = [
  'offset-orb',
  'half-disc',
  'horizon-slab',
  'quarter-fan',
  'bauhaus-arch',
  'crescent-cut',
];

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
  { id: 'draft-2', shape: 'stamp-pine', pigment: 2, material: 'vellum', rotation: 0, flipped: false, inverted: false },
  { id: 'draft-3', shape: 'stamp-cat', pigment: 4, material: 'card', rotation: 0, flipped: false, inverted: false },
  { id: 'draft-4', shape: 'stamp-cloud', pigment: 0, material: 'cutout', rotation: 0, flipped: false, inverted: false },
];

const SAMPLE_TITLES = [
  'Moonlit Cat & Pines',
  'Sunset Torii & Wave',
  'Harbor Sailboat',
  'Fox in the Pines',
  'Koi & Drifting Cloud',
  'Morning Café Study',
  'Songbird at Dawn',
  'Nordic Hillside Cabin',
];

export const ComposerModal: React.FC<ComposerModalProps> = ({ open, onPublish, onClose }) => {
  const [title, setTitle] = useState('Moonlit Cat & Pines');
  const [sheets, setSheets] = useState<PaperSheet[]>(() => INITIAL_DRAFT.map((s) => ({ ...s })));
  const [selectedIdx, setSelectedIdx] = useState(2);
  const [shapeTab, setShapeTab] = useState<ShapeTab>('stamps');
  const [publishing, setPublishing] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);

  const validation = useMemo(() => validateCustomShadowbox(sheets), [sheets]);
  const activeSheet = sheets[selectedIdx] ?? sheets[0]!;
  const activeIsStamp = ART_STAMP_SET.has(activeSheet.shape);
  const activeIsChiral = isShapeStrictlyChiral(activeSheet.shape);

  if (!open) return null;

  const selectLayer = (idx: number) => {
    setSelectedIdx(idx);
    const chosen = sheets[idx];
    if (chosen) {
      setShapeTab(ART_STAMP_SET.has(chosen.shape) ? 'stamps' : 'geometric');
    }
  };

  const updateActive = (patch: Partial<PaperSheet>) => {
    playSheetTurn(600);
    setPublishError(null);
    setSheets((prev) =>
      prev.map((s, idx) => {
        if (idx !== selectedIdx) return s;
        const next = { ...s, ...patch };
        if (patch.shape && !isShapeStrictlyChiral(patch.shape)) {
          next.flipped = false;
        }
        return next;
      })
    );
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
    const nextShape =
      ART_STAMP_SHAPES.find((sh) => !used.has(sh)) ??
      GEOMETRIC_SHAPES.find((sh) => !used.has(sh)) ??
      'stamp-bird';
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
    setShapeTab(ART_STAMP_SET.has(nextShape) ? 'stamps' : 'geometric');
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
    for (let attempt = 0; attempt < 24; attempt++) {
      const stamps = [...ART_STAMP_SHAPES].sort(() => Math.random() - 0.5);
      const backdrops = [...BACKDROP_SHAPES].sort(() => Math.random() - 0.5);
      const useWindow = Math.random() < 0.25;
      const candidate: PaperSheet[] = [
        {
          id: 'draft-1',
          shape: backdrops[0]!,
          pigment: 1,
          material: 'vellum',
          rotation: (Math.random() < 0.5 ? 0 : 1) as RotationSteps,
          flipped: false,
          inverted: false,
        },
        {
          id: 'draft-2',
          shape: useWindow ? 'bauhaus-arch' : stamps[0]!,
          pigment: 2,
          material: 'vellum',
          rotation: 0,
          flipped: !useWindow && isShapeStrictlyChiral(stamps[0]!) && Math.random() < 0.35,
          inverted: useWindow,
        },
        {
          id: 'draft-3',
          shape: stamps[1]!,
          pigment: 4,
          material: Math.random() < 0.65 ? 'card' : 'vellum',
          rotation: 0,
          flipped: isShapeStrictlyChiral(stamps[1]!) && Math.random() < 0.45,
          inverted: false,
        },
        {
          id: 'draft-4',
          shape: Math.random() < 0.65 ? stamps[2]! : 'crescent-cut',
          pigment: 0,
          material: 'cutout',
          rotation: (Math.random() < 0.65 ? 0 : 3) as RotationSteps,
          flipped: false,
          inverted: false,
        },
      ];
      if (validateCustomShadowbox(candidate).valid) {
        validDraft = candidate;
        break;
      }
    }
    const chosen = validDraft ?? INITIAL_DRAFT.map((s) => ({ ...s }));
    setPublishError(null);
    setSheets(chosen);
    setSelectedIdx(2);
    setShapeTab(ART_STAMP_SET.has(chosen[2]!.shape) ? 'stamps' : 'geometric');
    setTitle(SAMPLE_TITLES[Math.floor(Math.random() * SAMPLE_TITLES.length)]!);
  };

  const handleSubmit = async () => {
    if (!validation.valid || publishing) return;
    setPublishing(true);
    setPublishError(null);
    try {
      const normalized = sheets.map((s, idx) => ({ ...s, id: `sheet-${idx + 1}` }));
      const result = await onPublish(title.trim() || 'Untitled Study', normalized);
      if (result.ok) {
        onClose();
      } else {
        setPublishError(result.error || 'Could not publish right now — please try again.');
      }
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
                      onClick={() => selectLayer(idx)}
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
                    disabled={!activeIsChiral}
                    onClick={() => updateActive({ flipped: !activeSheet.flipped })}
                    title={
                      activeIsChiral
                        ? 'Mirror asymmetric silhouette horizontally (⇄)'
                        : 'Symmetric shape — pick an asymmetric stamp to flip'
                    }
                    className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                      activeSheet.flipped && activeIsChiral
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

              {/* Illustrated Art Stamps vs Geometric Stencils Tabs */}
              <div className="mt-2.5 flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setShapeTab('stamps')}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                    shapeTab === 'stamps'
                      ? 'bg-[#1e1b18] text-[#f6f1e6]'
                      : 'border border-[#3a2e1e]/15 bg-[#faf6ee] text-[#4d463c] hover:border-[#1e1b18]/40'
                  }`}
                >
                  <span>Art Stamps (12)</span>
                  {activeIsStamp && shapeTab !== 'stamps' && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#e04231]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShapeTab('geometric')}
                  className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[10.5px] font-bold transition-colors ${
                    shapeTab === 'geometric'
                      ? 'bg-[#1e1b18] text-[#f6f1e6]'
                      : 'border border-[#3a2e1e]/15 bg-[#faf6ee] text-[#4d463c] hover:border-[#1e1b18]/40'
                  }`}
                >
                  <span>Geometric (24)</span>
                  {!activeIsStamp && shapeTab !== 'geometric' && (
                    <span className="h-1.5 w-1.5 rounded-full bg-[#e04231]" />
                  )}
                </button>
              </div>

              {shapeTab === 'stamps' ? (
                /* Visual Illustrated Art Stamp Gallery with Miniature Crisp SVG Silhouettes */
                <div className="mt-2 grid max-h-44 grid-cols-3 gap-1.5 overflow-y-auto pr-0.5 sm:grid-cols-4">
                  {ART_STAMP_SHAPES.map((shape: CutoutShapeId) => {
                    const selected = activeSheet.shape === shape;
                    const fillHex =
                      activeSheet.material === 'cutout'
                        ? selected
                          ? '#f6f1e6'
                          : '#3a342c'
                        : getPigmentHex(activeSheet.pigment, activeSheet.material);
                    return (
                      <button
                        key={shape}
                        type="button"
                        onClick={() => updateActive({ shape })}
                        className={`flex flex-col items-center justify-center gap-0.5 rounded-lg border px-1.5 py-1.5 text-center transition-colors ${
                          selected
                            ? 'border-[#1e1b18] bg-[#1e1b18] text-[#f6f1e6]'
                            : 'border-[#3a2e1e]/15 bg-[#faf6ee] text-[#3a342c] hover:border-[#1e1b18]/45'
                        }`}
                      >
                        <svg
                          viewBox="0 0 240 240"
                          className="h-7 w-7 shrink-0"
                          aria-hidden="true"
                        >
                          <path d={getCutoutSvgPath(shape)} fill={fillHex} fillRule="nonzero" />
                        </svg>
                        <span className="w-full truncate text-[9.5px] leading-tight font-semibold">
                          {SHAPE_LABELS[shape]}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                /* 24 Architectural & Chiral Geometric Stencils with Miniature SVG Preview Icons */
                <div className="mt-2 grid max-h-44 grid-cols-2 gap-1 overflow-y-auto pr-0.5 sm:grid-cols-3">
                  {GEOMETRIC_SHAPES.map((shape: CutoutShapeId) => {
                    const selected = activeSheet.shape === shape;
                    const fillHex =
                      activeSheet.material === 'cutout'
                        ? selected
                          ? '#f6f1e6'
                          : '#3a342c'
                        : getPigmentHex(activeSheet.pigment, activeSheet.material);
                    return (
                      <button
                        key={shape}
                        type="button"
                        onClick={() => updateActive({ shape })}
                        className={`flex items-center gap-1.5 rounded-md border px-1.5 py-1 text-left text-[10px] font-semibold transition-colors ${
                          selected
                            ? 'border-[#1e1b18] bg-[#1e1b18] text-[#f6f1e6]'
                            : 'border-[#3a2e1e]/12 bg-[#faf6ee] text-[#3a342c] hover:border-[#1e1b18]/40'
                        }`}
                      >
                        <svg
                          viewBox="0 0 240 240"
                          className="h-4 w-4 shrink-0"
                          aria-hidden="true"
                        >
                          <path d={getCutoutSvgPath(shape)} fill={fillHex} fillRule="nonzero" />
                        </svg>
                        <span className="truncate">{SHAPE_LABELS[shape]}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {publishError && (
              <div
                role="alert"
                className="rounded-lg border border-[#e04231]/35 bg-[#e04231]/10 px-2.5 py-2 text-[11px] font-semibold text-[#a5281a]"
              >
                {publishError}
              </div>
            )}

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
