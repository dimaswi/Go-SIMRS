import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { usePermission } from "@/hooks/usePermission";
import { setPageTitle } from "@/lib/page-title";
import {
  visiteApi,
  type VisiteRoomData,
  type VisiteUnitData,
  type VisiteBedData,
  type VisiteBedPatient,
  type VisiteSlotMapping,
  type VisiteFloorConfig,
} from "@/lib/api/visite";
import {
  BLUEPRINT_FLOORS,
  type BlueprintSlot,
  type BlueprintZone,
} from "./blueprint-data";
import { VisiteDrawer } from "./visite-drawer";
import { SlotMappingDialog, type EditableCanvasItem } from "./slot-mapping-dialog";
import { AddSvgDialog, svgToDataUri } from "./add-svg-dialog";
import { FloorDialog, type FloorEditTarget } from "./floor-dialog";
import {
  ArrowLeft,
  RefreshCw,
  Search,
  Map as MapIcon,
  LayoutGrid,
  SlidersHorizontal,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Stethoscope,
  BedDouble,
  UserCheck,
  X,
  Plus,
  RotateCcw,
  Save,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Move,
  SquarePlus,
  ImagePlus,
  Trash2,
  Eraser,
  Pencil,
  Star,
} from "lucide-react";
import { cn } from "@/lib/utils";

const GRID_SNAP = 4;
const SNAP_THRESHOLD = 6;
const CANVAS_CENTER_X = 560;
const CANVAS_CENTER_Y = 360;
const MIN_SLOT_W = 44;
const MIN_SLOT_H = 40;
const MIN_ZONE_W = 32;
const MIN_ZONE_H = 24;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4.0;
const DEFAULT_FLOOR_STORAGE_KEY = "visite_default_floor_key";

interface SnapGuideLine {
  orientation: "v" | "h";
  pos: number;
  isCenter?: boolean;
}

interface LiveGeomState {
  id: string;
  itemType: "slot" | "zone" | "svg";
  x: number;
  y: number;
  w: number;
  h: number;
}

type ResizeDirection = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

interface EffectiveFloor {
  key: string;
  label: string;
  shortLabel: string;
  elevation: string;
  description: string;
  zones: BlueprintZone[];
  slots: BlueprintSlot[];
  isCustom: boolean;
  isDefault: boolean;
}

interface CameraState {
  x: number; // world X at top-left of viewport
  y: number; // world Y at top-left of viewport
  zoom: number; // screen px per world unit
}

interface ResolvedSvgData {
  item: EditableCanvasItem;
  dataUri: string;
  label: string;
  preserveAspect: boolean;
  mapping: VisiteSlotMapping;
}

interface ResolvedZoneData {
  zone: EditableCanvasItem;
  kind: BlueprintZone["kind"];
  label: string;
  sublabel?: string;
  mapping?: VisiteSlotMapping;
}

interface ResolvedSlotData {
  slot: EditableCanvasItem;
  mapping?: VisiteSlotMapping;
  displayName: string;
  roomName?: string;
  unitName?: string;
  beds: VisiteBedData[];
  occupiedCount: number;
  visitedCount: number;
  unvisitedCount: number;
  hasAlert: boolean;
}

interface ActiveDragState {
  action: "move" | "resize";
  dir?: ResizeDirection;
  itemId: string;
  itemType: "slot" | "zone" | "svg";
  startClientX: number;
  startClientY: number;
  startSvgX: number;
  startSvgY: number;
  origX: number;
  origY: number;
  origW: number;
  origH: number;
  moved: boolean;
}

interface ActivePanState {
  pointerId: number;
  startClientX: number;
  startClientY: number;
  origCamX: number;
  origCamY: number;
  origZoom: number;
}

interface ActivePinchState {
  startDist: number;
  startMidClientX: number;
  startMidClientY: number;
  startCamX: number;
  startCamY: number;
  startZoom: number;
  worldMidX: number;
  worldMidY: number;
}

function snap(val: number): number {
  return Math.round(val / GRID_SNAP) * GRID_SNAP;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function truncateText(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return text.slice(0, Math.max(2, maxChars - 1)) + "…";
}

function getZonePalette(kind: string) {
  switch (kind) {
    case "nurse":
      return { fill: "#ECFDF5", stroke: "#6EE7B7", text: "#065F46", sub: "#047857", dashed: false };
    case "corridor":
      return { fill: "#F2EFE9", stroke: "#DFDAD0", text: "#78716C", sub: "#A8A29E", dashed: false };
    case "lift":
      return { fill: "#ECE8E0", stroke: "#CFC9BE", text: "#57534E", sub: "#78716C", dashed: true };
    case "poli":
      return { fill: "#F8F6F1", stroke: "#DDD8CE", text: "#57534E", sub: "#78716C", dashed: false };
    case "parking":
    case "outdoor":
      return { fill: "#F5F3EE", stroke: "#DDD8CE", text: "#78716C", sub: "#A8A29E", dashed: true };
    case "existing":
      return { fill: "#F0EDE7", stroke: "#D6D1C7", text: "#78716C", sub: "#A8A29E", dashed: true };
    default:
      return { fill: "#F7F5F0", stroke: "#DFDAD0", text: "#57534E", sub: "#78716C", dashed: false };
  }
}

/**
 * Renders 8-direction resize hit zones (N, S, E, W, NW, NE, SW, SE),
 * visible crisp handles on hover/selection, and a quick-delete × button when selected.
 */
function ResizeHandles8Way({
  x,
  y,
  w,
  h,
  showVisual,
  showDelete,
  active,
  onStartResize,
  onQuickDelete,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  showVisual: boolean;
  showDelete?: boolean;
  active: boolean;
  onStartResize: (e: React.PointerEvent, dir: ResizeDirection) => void;
  onQuickDelete?: (e: React.PointerEvent) => void;
}) {
  const edgeThick = 8;
  const cornerHit = 11;
  const handleFill = active ? "#047857" : "#059669";

  const midX = x + w / 2;
  const midY = y + h / 2;
  const edgeBarW = Math.min(18, Math.max(8, w * 0.25));
  const edgeBarH = Math.min(18, Math.max(8, h * 0.25));

  return (
    <g>
      <rect x={x + 6} y={y - edgeThick / 2} width={Math.max(4, w - 12)} height={edgeThick} fill="transparent" className="cursor-ns-resize" onPointerDown={(e) => onStartResize(e, "n")} />
      <rect x={x + 6} y={y + h - edgeThick / 2} width={Math.max(4, w - 12)} height={edgeThick} fill="transparent" className="cursor-ns-resize" onPointerDown={(e) => onStartResize(e, "s")} />
      <rect x={x - edgeThick / 2} y={y + 6} width={edgeThick} height={Math.max(4, h - 12)} fill="transparent" className="cursor-ew-resize" onPointerDown={(e) => onStartResize(e, "w")} />
      <rect x={x + w - edgeThick / 2} y={y + 6} width={edgeThick} height={Math.max(4, h - 12)} fill="transparent" className="cursor-ew-resize" onPointerDown={(e) => onStartResize(e, "e")} />

      <rect x={x - cornerHit / 2} y={y - cornerHit / 2} width={cornerHit} height={cornerHit} fill="transparent" className="cursor-nwse-resize" onPointerDown={(e) => onStartResize(e, "nw")} />
      <rect x={x + w - cornerHit / 2} y={y - cornerHit / 2} width={cornerHit} height={cornerHit} fill="transparent" className="cursor-nesw-resize" onPointerDown={(e) => onStartResize(e, "ne")} />
      <rect x={x - cornerHit / 2} y={y + h - cornerHit / 2} width={cornerHit} height={cornerHit} fill="transparent" className="cursor-nesw-resize" onPointerDown={(e) => onStartResize(e, "sw")} />
      <rect x={x + w - cornerHit / 2} y={y + h - cornerHit / 2} width={cornerHit} height={cornerHit} fill="transparent" className="cursor-nwse-resize" onPointerDown={(e) => onStartResize(e, "se")} />

      {showVisual && (
        <g pointerEvents="none">
          <rect x={midX - edgeBarW / 2} y={y - 2.5} width={edgeBarW} height={5} rx="2" fill={handleFill} stroke="#FFFFFF" strokeWidth="1" />
          <rect x={midX - edgeBarW / 2} y={y + h - 2.5} width={edgeBarW} height={5} rx="2" fill={handleFill} stroke="#FFFFFF" strokeWidth="1" />
          <rect x={x - 2.5} y={midY - edgeBarH / 2} width={5} height={edgeBarH} rx="2" fill={handleFill} stroke="#FFFFFF" strokeWidth="1" />
          <rect x={x + w - 2.5} y={midY - edgeBarH / 2} width={5} height={edgeBarH} rx="2" fill={handleFill} stroke="#FFFFFF" strokeWidth="1" />
          <rect x={x - 3.5} y={y - 3.5} width={7} height={7} rx="1.5" fill={handleFill} stroke="#FFFFFF" strokeWidth="1.2" />
          <rect x={x + w - 3.5} y={y - 3.5} width={7} height={7} rx="1.5" fill={handleFill} stroke="#FFFFFF" strokeWidth="1.2" />
          <rect x={x - 3.5} y={y + h - 3.5} width={7} height={7} rx="1.5" fill={handleFill} stroke="#FFFFFF" strokeWidth="1.2" />
          <rect x={x + w - 3.5} y={y + h - 3.5} width={7} height={7} rx="1.5" fill={handleFill} stroke="#FFFFFF" strokeWidth="1.2" />
        </g>
      )}

      {showDelete && onQuickDelete && !active && (
        <g
          transform={`translate(${x + w - 14}, ${y - 11})`}
          className="cursor-pointer"
          onPointerDown={onQuickDelete}
        >
          <circle cx="0" cy="0" r="8" fill="#E11D48" stroke="#FFFFFF" strokeWidth="1.5" />
          <path
            d="M -2.8 -2.8 L 2.8 2.8 M 2.8 -2.8 L -2.8 2.8"
            stroke="#FFFFFF"
            strokeWidth="1.5"
            strokeLinecap="round"
            pointerEvents="none"
          />
        </g>
      )}
    </g>
  );
}

export default function VisitePage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { hasPermission } = usePermission();

  const canEditLayout =
    hasPermission("rooms.update") ||
    hasPermission("floor_plan.update") ||
    hasPermission("settings.update") ||
    hasPermission("settings.view");

  // Board state
  const [rooms, setRooms] = useState<VisiteRoomData[]>([]);
  const [savedMappings, setSavedMappings] = useState<Record<string, VisiteSlotMapping>>({});
  const [slotMappings, setSlotMappings] = useState<Record<string, VisiteSlotMapping>>({});
  const [floorConfigs, setFloorConfigs] = useState<VisiteFloorConfig[]>([]);
  const [layoutDirty, setLayoutDirty] = useState(false);
  const [currentEmployeeId, setCurrentEmployeeId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // View & Filter state
  const [activeFloorKey, setActiveFloorKey] = useState<string>(() => {
    try {
      return localStorage.getItem(DEFAULT_FLOOR_STORAGE_KEY) || "lt1";
    } catch {
      return "lt1";
    }
  });
  const [localDefaultFloorKey, setLocalDefaultFloorKey] = useState<string | null>(() => {
    try {
      return localStorage.getItem(DEFAULT_FLOOR_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const hasInitializedDefaultFloorRef = useRef(false);
  const [viewMode, setViewMode] = useState<"map" | "grid">("map");
  const [editMode, setEditMode] = useState(false);
  const [onlyMyPatients, setOnlyMyPatients] = useState(false);
  const [onlyUnvisited, setOnlyUnvisited] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Infinite Canvas Viewport & Camera State
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({ w: 1280, h: 720 });
  const [camera, setCamera] = useState<CameraState>({ x: -40, y: -10, zoom: 1 });
  const cameraRef = useRef<CameraState>(camera);
  cameraRef.current = camera;
  const camAnimRafRef = useRef<number | null>(null);

  const cancelCameraAnimation = useCallback(() => {
    if (camAnimRafRef.current !== null) {
      cancelAnimationFrame(camAnimRafRef.current);
      camAnimRafRef.current = null;
    }
  }, []);

  const animateCameraTo = useCallback(
    (target: CameraState, durationMs = 260) => {
      cancelCameraAnimation();
      const from = cameraRef.current;
      const clampedTarget: CameraState = {
        x: target.x,
        y: target.y,
        zoom: clamp(Math.round(target.zoom * 1000) / 1000, MIN_ZOOM, MAX_ZOOM),
      };
      if (
        durationMs <= 0 ||
        (Math.abs(from.x - clampedTarget.x) < 0.5 &&
          Math.abs(from.y - clampedTarget.y) < 0.5 &&
          Math.abs(from.zoom - clampedTarget.zoom) < 0.002)
      ) {
        setCamera(clampedTarget);
        return;
      }

      const startTime = performance.now();
      const step = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / durationMs);
        const ease = 1 - Math.pow(1 - rawT, 3);
        setCamera({
          x: from.x + (clampedTarget.x - from.x) * ease,
          y: from.y + (clampedTarget.y - from.y) * ease,
          zoom: Math.round((from.zoom + (clampedTarget.zoom - from.zoom) * ease) * 1000) / 1000,
        });
        if (rawT < 1) {
          camAnimRafRef.current = requestAnimationFrame(step);
        } else {
          camAnimRafRef.current = null;
        }
      };
      camAnimRafRef.current = requestAnimationFrame(step);
    },
    [cancelCameraAnimation]
  );

  useEffect(() => {
    return () => cancelCameraAnimation();
  }, [cancelCameraAnimation]);

  // Pointer & Multi-Touch Gesture Refs
  const dragRef = useRef<ActiveDragState | null>(null);
  const panRef = useRef<ActivePanState | null>(null);
  const pinchRef = useRef<ActivePinchState | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const clipboardRef = useRef<{
    itemType: "slot" | "zone" | "svg";
    label: string;
    sublabel?: string;
    category?: string;
    svgContent?: string;
    preserveAspect?: boolean;
    x: number;
    y: number;
    w: number;
    h: number;
    pasteCount: number;
  } | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [liveGeom, setLiveGeom] = useState<LiveGeomState | null>(null);
  const liveGeomRef = useRef<LiveGeomState | null>(null);
  const [snapGuides, setSnapGuides] = useState<SnapGuideLine[]>([]);
  const [hoveredEditId, setHoveredEditId] = useState<string | null>(null);
  const [isPanning, setIsPanning] = useState(false);

  // Interactive selection state
  const [selectedVisitId, setSelectedVisitId] = useState<number | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [hoveredBed, setHoveredBed] = useState<{
    bed: VisiteBedData;
    roomLabel: string;
  } | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // Dialog states
  const [editingItem, setEditingItem] = useState<EditableCanvasItem | null>(null);
  const [mappingDialogOpen, setMappingDialogOpen] = useState(false);
  const [addSvgOpen, setAddSvgOpen] = useState(false);
  const [floorDialogOpen, setFloorDialogOpen] = useState(false);
  const [floorDialogMode, setFloorDialogMode] = useState<"create" | "edit">("create");
  const [floorDialogTarget, setFloorDialogTarget] = useState<FloorEditTarget | null>(null);
  const [savingMapping, setSavingMapping] = useState(false);

  useEffect(() => {
    setPageTitle("Visite");
  }, []);

  // Measure full-viewport canvas container accurately on resize
  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewport({ w: rect.width, h: rect.height });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, viewMode]);

  const fetchBoard = useCallback(
    async (silent = false) => {
      try {
        if (silent) setRefreshing(true);
        else setLoading(true);
        const res = await visiteApi.getBoard();
        const data = res.data?.data;
        const loadedMappings = data?.slot_mappings || {};
        const loadedFloors = data?.floors || [];
        setRooms(data?.rooms || []);
        setSavedMappings(loadedMappings);
        setSlotMappings(loadedMappings);
        setFloorConfigs(loadedFloors);
        setLayoutDirty(false);
        setCurrentEmployeeId(data?.current_employee_id ?? null);

        if (!hasInitializedDefaultFloorRef.current) {
          hasInitializedDefaultFloorRef.current = true;
          const hiddenKeys = new Set(loadedFloors.filter((f) => f.hidden).map((f) => f.key));
          const allVisibleKeys = new Set<string>([
            ...BLUEPRINT_FLOORS.filter((f) => !hiddenKeys.has(f.key)).map((f) => f.key),
            ...loadedFloors.filter((f) => f.custom && !f.hidden).map((f) => f.key),
          ]);

          const explicitDefault = loadedFloors.find((f) => f.is_default && !f.hidden);
          if (explicitDefault) {
            setActiveFloorKey(explicitDefault.key);
            setLocalDefaultFloorKey(explicitDefault.key);
            try {
              localStorage.setItem(DEFAULT_FLOOR_STORAGE_KEY, explicitDefault.key);
            } catch {
              // ignore storage errors
            }
          } else {
            let storedKey: string | null = null;
            try {
              storedKey = localStorage.getItem(DEFAULT_FLOOR_STORAGE_KEY);
            } catch {
              storedKey = null;
            }
            if (storedKey && allVisibleKeys.has(storedKey)) {
              setActiveFloorKey(storedKey);
            } else if (allVisibleKeys.has("lt1")) {
              setActiveFloorKey("lt1");
            } else {
              const firstVisible = Array.from(allVisibleKeys)[0];
              if (firstVisible) setActiveFloorKey(firstVisible);
            }
          }
        }
      } catch (err: any) {
        toast({
          title: "Gagal memuat papan visite",
          description: err?.response?.data?.error || "Terjadi kesalahan saat mengambil data rawat inap.",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    fetchBoard(false);
  }, [fetchBoard]);

  // Convert screen client coords -> infinite world SVG coords
  const clientToWorld = useCallback((clientX: number, clientY: number) => {
    const el = canvasWrapRef.current;
    const cam = cameraRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    return {
      x: cam.x + (clientX - rect.left) / cam.zoom,
      y: cam.y + (clientY - rect.top) / cam.zoom,
    };
  }, []);

  // Zoom centered around a screen point (sx, sy relative to canvas container)
  const zoomAtScreenPoint = useCallback(
    (targetZoom: number, sx: number, sy: number, animate = false) => {
      cancelCameraAnimation();
      const prev = cameraRef.current;
      const nextZoom = clamp(Math.round(targetZoom * 1000) / 1000, MIN_ZOOM, MAX_ZOOM);
      if (nextZoom === prev.zoom) return;
      const worldX = prev.x + sx / prev.zoom;
      const worldY = prev.y + sy / prev.zoom;
      const nextCam = {
        x: worldX - sx / nextZoom,
        y: worldY - sy / nextZoom,
        zoom: nextZoom,
      };
      if (animate) animateCameraTo(nextCam, 200);
      else setCamera(nextCam);
    },
    [cancelCameraAnimation, animateCameraTo]
  );

  const zoomAtCenter = useCallback(
    (factorOrZoom: number, isDelta = false) => {
      const sx = viewport.w / 2;
      const sy = viewport.h / 2;
      const nextZ = isDelta ? cameraRef.current.zoom * factorOrZoom : factorOrZoom;
      zoomAtScreenPoint(nextZ, sx, sy, true);
    },
    [viewport.w, viewport.h, zoomAtScreenPoint]
  );

  const focusBoxOnCanvas = useCallback(
    (box: { x: number; y: number; w: number; h: number }) => {
      const targetZoom = clamp(
        Math.min((viewport.w * 0.5) / Math.max(90, box.w), (viewport.h * 0.5) / Math.max(90, box.h)),
        1.35,
        2.5
      );
      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      animateCameraTo(
        {
          x: cx - viewport.w / targetZoom / 2,
          y: cy - viewport.h / targetZoom / 2,
          zoom: targetZoom,
        },
        260
      );
    },
    [viewport.w, viewport.h, animateCameraTo]
  );

  // Non-passive wheel listener for smooth Trackpad 2-finger pinch (ctrlKey) & 2-finger pan/scroll!
  useEffect(() => {
    const el = canvasWrapRef.current;
    if (!el || viewMode !== "map" || loading) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      cancelCameraAnimation();
      const rect = el.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;

      if (e.ctrlKey || e.metaKey) {
        // Trackpad 2-finger pinch-to-zoom OR Ctrl+Scroll wheel
        const factor = Math.exp(-e.deltaY * 0.008);
        zoomAtScreenPoint(cameraRef.current.zoom * factor, sx, sy, false);
      } else {
        // Trackpad 2-finger pan OR mouse scroll pan across infinite canvas
        setCamera((prev) => ({
          ...prev,
          x: prev.x + e.deltaX / prev.zoom,
          y: prev.y + e.deltaY / prev.zoom,
        }));
      }
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, [viewMode, loading, zoomAtScreenPoint, cancelCameraAnimation]);

  const persistMappings = useCallback(
    async (nextMappings: Record<string, VisiteSlotMapping>, successTitle?: string, successDesc?: string) => {
      try {
        setSavingMapping(true);
        await visiteApi.saveMappings(nextMappings);
        setSavedMappings(nextMappings);
        setSlotMappings(nextMappings);
        setLayoutDirty(false);
        if (successTitle) {
          toast({ title: successTitle, description: successDesc });
        }
        return true;
      } catch (err: any) {
        toast({
          title: "Gagal menyimpan denah",
          description: err?.response?.data?.error || "Terjadi kesalahan saat menyimpan perubahan.",
          variant: "destructive",
        });
        return false;
      } finally {
        setSavingMapping(false);
      }
    },
    [toast]
  );

  // Lookup maps for rooms & units
  const { roomById, unitById } = useMemo(() => {
    const rMap = new Map<number, VisiteRoomData>();
    const uMap = new Map<number, { unit: VisiteUnitData; room: VisiteRoomData }>();
    for (const room of rooms) {
      rMap.set(room.id, room);
      for (const unit of room.units || []) {
        uMap.set(unit.id, { unit, room });
      }
    }
    return { roomById: rMap, unitById: uMap };
  }, [rooms]);

  const matchesPatientFilter = useCallback(
    (patient?: VisiteBedPatient): boolean => {
      if (!patient) return false;
      if (onlyMyPatients && currentEmployeeId && patient.doctor_id !== currentEmployeeId) {
        return false;
      }
      if (onlyUnvisited && patient.visited_today) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const hay = [
          patient.name,
          patient.medical_record_number,
          patient.doctor_name,
          patient.diagnosis,
          patient.room_name,
          patient.unit_name,
          patient.bed_number,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    },
    [onlyMyPatients, onlyUnvisited, currentEmployeeId, searchQuery]
  );

  const hasActiveFilter = onlyMyPatients || onlyUnvisited || searchQuery.trim().length > 0;

  const globalStats = useMemo(() => {
    let totalBeds = 0;
    let occupied = 0;
    let visited = 0;
    let unvisited = 0;
    let myPatients = 0;

    for (const room of rooms) {
      for (const unit of room.units || []) {
        for (const bed of unit.beds || []) {
          totalBeds++;
          if (bed.current_patient) {
            occupied++;
            if (bed.current_patient.visited_today) visited++;
            else unvisited++;
            if (currentEmployeeId && bed.current_patient.doctor_id === currentEmployeeId) {
              myPatients++;
            }
          }
        }
      }
    }
    return { totalBeds, occupied, visited, unvisited, myPatients };
  }, [rooms, currentEmployeeId]);

  // Effective list of visible floors (4 Master Plan defaults with overrides + custom admin-added floors)
  const effectiveFloors = useMemo<EffectiveFloor[]>(() => {
    const configByKey = new Map<string, VisiteFloorConfig>();
    let backendDefaultKey: string | null = null;
    for (const fc of floorConfigs) {
      configByKey.set(fc.key, fc);
      if (fc.is_default && !fc.hidden) {
        backendDefaultKey = fc.key;
      }
    }
    const resolvedDefaultKey = backendDefaultKey || localDefaultFloorKey;

    const list: EffectiveFloor[] = [];
    for (const base of BLUEPRINT_FLOORS) {
      const ov = configByKey.get(base.key);
      if (ov?.hidden) continue;
      list.push({
        key: base.key,
        label: ov?.label || base.label,
        shortLabel: ov?.short_label || base.shortLabel,
        elevation: ov?.elevation !== undefined ? ov.elevation : base.elevation,
        description: ov?.description !== undefined ? ov.description : base.description,
        zones: base.zones,
        slots: base.slots,
        isCustom: false,
        isDefault: resolvedDefaultKey === base.key,
      });
    }

    const defaultKeys = new Set<string>(BLUEPRINT_FLOORS.map((f) => f.key));
    for (const fc of floorConfigs) {
      if (fc.hidden || defaultKeys.has(fc.key)) continue;
      list.push({
        key: fc.key,
        label: fc.label || fc.short_label,
        shortLabel: fc.short_label || fc.label,
        elevation: fc.elevation || "",
        description: fc.description || "",
        zones: [],
        slots: [],
        isCustom: true,
        isDefault: resolvedDefaultKey === fc.key,
      });
    }

    return list;
  }, [floorConfigs, localDefaultFloorKey]);

  // Keep activeFloorKey valid if a floor was removed/hidden
  useEffect(() => {
    if (effectiveFloors.length > 0 && !effectiveFloors.some((f) => f.key === activeFloorKey)) {
      setActiveFloorKey(effectiveFloors[0].key);
    }
  }, [effectiveFloors, activeFloorKey]);

  const resolveFloorSvgs = useCallback(
    (floor: EffectiveFloor): ResolvedSvgData[] => {
      const list: ResolvedSvgData[] = [];
      for (const [id, m] of Object.entries(slotMappings)) {
        if (m.hidden || m.item_type !== "svg" || m.floor !== floor.key || !m.svg_content) continue;
        const dataUri = svgToDataUri(m.svg_content);
        if (!dataUri) continue;
        const label = m.label || "SVG Kustom";
        const preserveAspect = m.preserve_aspect !== false;
        list.push({
          item: {
            id,
            itemType: "svg",
            defaultLabel: label,
            category: "svg",
            svgContent: m.svg_content,
            preserveAspect,
            x: m.x ?? 96,
            y: m.y ?? 44,
            w: m.w ?? 240,
            h: m.h ?? 180,
            isCustom: true,
          },
          dataUri,
          label,
          preserveAspect,
          mapping: m,
        });
      }
      return list;
    },
    [slotMappings]
  );

  const resolveFloorZones = useCallback(
    (floor: EffectiveFloor): ResolvedZoneData[] => {
      const list: ResolvedZoneData[] = [];

      for (const base of floor.zones) {
        const m = slotMappings[base.id];
        if (m?.hidden) continue;
        const kind = (m?.category as BlueprintZone["kind"]) || base.kind;
        const label = m?.label ?? base.label;
        const sublabel = m?.sublabel !== undefined ? m.sublabel : base.sublabel;
        list.push({
          zone: {
            id: base.id,
            itemType: "zone",
            defaultLabel: base.label,
            defaultSublabel: base.sublabel,
            category: kind,
            x: m?.x ?? base.x,
            y: m?.y ?? base.y,
            w: m?.w ?? base.w,
            h: m?.h ?? base.h,
            isCustom: false,
          },
          kind,
          label,
          sublabel,
          mapping: m,
        });
      }

      for (const [zid, m] of Object.entries(slotMappings)) {
        if (!m.custom || m.hidden || m.item_type !== "zone" || m.floor !== floor.key) continue;
        const kind = (m.category as BlueprintZone["kind"]) || "service";
        const label = m.label || "Area Baru";
        list.push({
          zone: {
            id: zid,
            itemType: "zone",
            defaultLabel: label,
            defaultSublabel: m.sublabel,
            category: kind,
            x: m.x ?? 460,
            y: m.y ?? 280,
            w: m.w ?? 140,
            h: m.h ?? 80,
            isCustom: true,
          },
          kind,
          label,
          sublabel: m.sublabel,
          mapping: m,
        });
      }

      return list;
    },
    [slotMappings]
  );

  const resolveFloorSlots = useCallback(
    (floor: EffectiveFloor): ResolvedSlotData[] => {
      const combinedSlots: EditableCanvasItem[] = [];

      for (const base of floor.slots) {
        const m = slotMappings[base.id];
        if (m?.hidden) continue;
        combinedSlots.push({
          id: base.id,
          itemType: "slot",
          defaultLabel: base.defaultLabel,
          category: base.category,
          x: m?.x ?? base.x,
          y: m?.y ?? base.y,
          w: m?.w ?? base.w,
          h: m?.h ?? base.h,
          isCustom: false,
        });
      }

      for (const [sid, m] of Object.entries(slotMappings)) {
        if (!m.custom || m.hidden || m.item_type === "zone" || m.item_type === "svg" || m.floor !== floor.key) continue;
        combinedSlots.push({
          id: sid,
          itemType: "slot",
          defaultLabel: m.label || "Kamar Baru",
          category: (m.category as BlueprintSlot["category"]) || "inpatient",
          x: m.x ?? 480,
          y: m.y ?? 300,
          w: m.w ?? 96,
          h: m.h ?? 76,
          isCustom: true,
        });
      }

      return combinedSlots.map((slot) => {
        const mapping = slotMappings[slot.id];
        let beds: VisiteBedData[] = [];
        let displayName = mapping?.label || slot.defaultLabel;
        let roomName: string | undefined;
        let unitName: string | undefined;

        if (mapping?.room_unit_id) {
          const found = unitById.get(mapping.room_unit_id);
          if (found) {
            beds = found.unit.beds || [];
            roomName = found.room.name;
            unitName = found.unit.name;
            displayName = mapping.label || found.unit.name;
          }
        } else if (mapping?.room_id) {
          const foundRoom = roomById.get(mapping.room_id);
          if (foundRoom) {
            beds = (foundRoom.units || []).flatMap((u) => u.beds || []);
            roomName = foundRoom.name;
            displayName = mapping.label || foundRoom.name;
          }
        }

        let occupiedCount = 0;
        let visitedCount = 0;
        let unvisitedCount = 0;
        let hasAlert = false;

        for (const b of beds) {
          if (b.current_patient) {
            occupiedCount++;
            if (b.current_patient.visited_today) visitedCount++;
            else unvisitedCount++;
            if (b.current_patient.allergy_count > 0 || b.current_patient.has_vital_alert) {
              hasAlert = true;
            }
          }
        }

        return {
          slot,
          mapping,
          displayName,
          roomName,
          unitName,
          beds,
          occupiedCount,
          visitedCount,
          unvisitedCount,
          hasAlert,
        };
      });
    },
    [slotMappings, unitById, roomById]
  );

  const floorStatsMap = useMemo(() => {
    const map: Record<string, { mapped: number; occupied: number; unvisited: number }> = {};

    for (const floor of effectiveFloors) {
      const resolved = resolveFloorSlots(floor);
      const seenBedIds = new Set<number>();
      let mapped = 0;
      let occupied = 0;
      let unvisited = 0;

      for (const r of resolved) {
        if (r.mapping?.room_id || r.mapping?.room_unit_id) mapped++;
        for (const b of r.beds) {
          if (seenBedIds.has(b.id)) continue;
          seenBedIds.add(b.id);
          if (b.current_patient) {
            occupied++;
            if (!b.current_patient.visited_today) unvisited++;
          }
        }
      }

      map[floor.key] = { mapped, occupied, unvisited };
    }
    return map;
  }, [effectiveFloors, resolveFloorSlots]);

  const activeFloor = useMemo<EffectiveFloor>(
    () =>
      effectiveFloors.find((f) => f.key === activeFloorKey) ||
      effectiveFloors[0] || {
        ...BLUEPRINT_FLOORS[0],
        isCustom: false,
        isDefault: false,
      },
    [effectiveFloors, activeFloorKey]
  );

  const activeFloorSvgs = useMemo(
    () => resolveFloorSvgs(activeFloor),
    [activeFloor, resolveFloorSvgs]
  );

  const activeFloorZones = useMemo(
    () => resolveFloorZones(activeFloor),
    [activeFloor, resolveFloorZones]
  );

  const activeFloorSlots = useMemo(
    () => resolveFloorSlots(activeFloor),
    [activeFloor, resolveFloorSlots]
  );

  // Center camera precisely on the canvas center point (CANVAS_CENTER_X, CANVAS_CENTER_Y)
  // while scaling zoom down if needed so all rooms remain visible around the center dot.
  const fitCanvasToContent = useCallback(
    (animate = false) => {
      const boxes: { x: number; y: number; w: number; h: number }[] = [];
      for (const s of activeFloorSvgs) boxes.push(s.item);
      for (const z of activeFloorZones) boxes.push(z.zone);
      for (const r of activeFloorSlots) boxes.push(r.slot);

      const pad = 48;
      let halfW = 540 + pad;
      let halfH = 340 + pad;

      if (boxes.length > 0) {
        let maxDx = 0;
        let maxDy = 0;
        for (const b of boxes) {
          maxDx = Math.max(maxDx, Math.abs(b.x - CANVAS_CENTER_X), Math.abs(b.x + b.w - CANVAS_CENTER_X));
          maxDy = Math.max(maxDy, Math.abs(b.y - CANVAS_CENTER_Y), Math.abs(b.y + b.h - CANVAS_CENTER_Y));
        }
        halfW = Math.max(240, maxDx + pad);
        halfH = Math.max(180, maxDy + pad);
      }

      const fitZoom = clamp(Math.min(viewport.w / (halfW * 2), viewport.h / (halfH * 2), 1), 0.35, 1);
      const targetCam: CameraState = {
        x: CANVAS_CENTER_X - viewport.w / fitZoom / 2,
        y: CANVAS_CENTER_Y - viewport.h / fitZoom / 2,
        zoom: Math.round(fitZoom * 1000) / 1000,
      };

      if (animate) animateCameraTo(targetCam, 260);
      else {
        cancelCameraAnimation();
        setCamera(targetCam);
      }
    },
    [activeFloorSvgs, activeFloorZones, activeFloorSlots, viewport.w, viewport.h, animateCameraTo, cancelCameraAnimation]
  );

  // Auto-center on the center dot when switching floors, loading, or resizing viewport
  const hasFittedRef = useRef<string | null>(null);
  useEffect(() => {
    if (loading || viewMode !== "map" || viewport.w <= 100 || viewport.h <= 100) return;
    const key = `${activeFloorKey}-${Math.round(viewport.w / 20)}x${Math.round(viewport.h / 20)}`;
    if (hasFittedRef.current !== key) {
      hasFittedRef.current = key;
      fitCanvasToContent();
    }
  }, [loading, viewMode, activeFloorKey, viewport.w, viewport.h, fitCanvasToContent]);

  const selectedEditableItem = useMemo<EditableCanvasItem | null>(() => {
    if (!selectedItemId) return null;
    const slotMatch = activeFloorSlots.find((r) => r.slot.id === selectedItemId);
    if (slotMatch) return slotMatch.slot;
    const zoneMatch = activeFloorZones.find((z) => z.zone.id === selectedItemId);
    if (zoneMatch) return zoneMatch.zone;
    const svgMatch = activeFloorSvgs.find((s) => s.item.id === selectedItemId);
    if (svgMatch) return svgMatch.item;
    return null;
  }, [selectedItemId, activeFloorSlots, activeFloorZones, activeFloorSvgs]);

  const deleteItemInDraft = useCallback((item: EditableCanvasItem) => {
    setSlotMappings((prev) => {
      const next = { ...prev };
      if (item.isCustom) {
        delete next[item.id];
      } else {
        next[item.id] = {
          ...(next[item.id] || {}),
          item_type: item.itemType,
          hidden: true,
          room_id: undefined,
          room_unit_id: undefined,
        };
      }
      return next;
    });
    setLayoutDirty(true);
    setSelectedItemId(null);
    setHoveredEditId(null);
  }, []);

  // Edit Mode Keyboard Shortcuts (Ctrl+C, Ctrl+V, Ctrl+D, Ctrl+S, Delete/Backspace, Arrows, Escape)
  useEffect(() => {
    if (!editMode || !canEditLayout || mappingDialogOpen || addSvgOpen || floorDialogOpen) return;

    const copyItem = (item: EditableCanvasItem) => {
      const m = slotMappings[item.id];
      const label = m?.label || item.defaultLabel;
      const sublabel = m?.sublabel !== undefined ? m.sublabel : item.defaultSublabel;
      clipboardRef.current = {
        itemType: item.itemType,
        label,
        sublabel,
        category: m?.category || item.category,
        svgContent: m?.svg_content || item.svgContent,
        preserveAspect: m?.preserve_aspect ?? item.preserveAspect,
        x: item.x,
        y: item.y,
        w: item.w,
        h: item.h,
        pasteCount: 0,
      };
      toast({
        title: "Disalin ke clipboard denah",
        description: `${label} — tekan Ctrl+V untuk menempel.`,
      });
    };

    const pasteClipboard = () => {
      const clip = clipboardRef.current;
      if (!clip) return;
      clip.pasteCount += 1;
      const offset = 24 * clip.pasteCount;
      const prefix = clip.itemType === "svg" ? "CUSTOM-SVG" : clip.itemType === "zone" ? "CUSTOM-Z" : "CUSTOM-R";
      const newId = `${prefix}-${activeFloorKey.toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}-${clip.pasteCount}`;
      const pasted: VisiteSlotMapping = {
        item_type: clip.itemType,
        floor: activeFloorKey,
        category: clip.category,
        label: clip.label,
        sublabel: clip.sublabel,
        svg_content: clip.svgContent,
        preserve_aspect: clip.preserveAspect,
        x: snap(clip.x + offset),
        y: snap(clip.y + offset),
        w: clip.w,
        h: clip.h,
        custom: true,
      };
      setSlotMappings((prev) => ({ ...prev, [newId]: pasted }));
      setLayoutDirty(true);
      setSelectedItemId(newId);
    };

    const nudgeSelected = (item: EditableCanvasItem, dx: number, dy: number) => {
      setSlotMappings((prev) => {
        const existing = prev[item.id] || {};
        return {
          ...prev,
          [item.id]: {
            ...existing,
            item_type: existing.item_type || item.itemType,
            x: snap(item.x + dx),
            y: snap(item.y + dy),
            w: existing.w ?? item.w,
            h: existing.h ?? item.h,
          },
        };
      });
      setLayoutDirty(true);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === "c" && selectedEditableItem) {
        e.preventDefault();
        copyItem(selectedEditableItem);
        return;
      }

      if (mod && key === "v" && clipboardRef.current) {
        e.preventDefault();
        pasteClipboard();
        return;
      }

      if (mod && key === "d" && selectedEditableItem) {
        e.preventDefault();
        copyItem(selectedEditableItem);
        pasteClipboard();
        return;
      }

      if (mod && key === "s") {
        e.preventDefault();
        if (layoutDirty && !savingMapping) {
          persistMappings(
            slotMappings,
            "Tata letak tersimpan",
            "Semua perubahan posisi, ukuran, dan SVG berhasil disimpan."
          );
        }
        return;
      }

      if ((e.key === "Delete" || e.key === "Backspace") && selectedEditableItem) {
        e.preventDefault();
        deleteItemInDraft(selectedEditableItem);
        return;
      }

      if (e.key === "Escape" && selectedItemId) {
        e.preventDefault();
        setSelectedItemId(null);
        return;
      }

      if (selectedEditableItem && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? GRID_SNAP * 4 : GRID_SNAP;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        nudgeSelected(selectedEditableItem, dx, dy);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    editMode,
    canEditLayout,
    selectedEditableItem,
    selectedItemId,
    slotMappings,
    activeFloorKey,
    layoutDirty,
    savingMapping,
    mappingDialogOpen,
    addSvgOpen,
    floorDialogOpen,
    deleteItemInDraft,
    persistMappings,
    toast,
  ]);

  const navigablePatients = useMemo(() => {
    const seen = new Set<number>();
    const list: VisiteBedPatient[] = [];

    const pushIfValid = (p?: VisiteBedPatient) => {
      if (!p || seen.has(p.visit_id)) return;
      if (hasActiveFilter && !matchesPatientFilter(p)) return;
      seen.add(p.visit_id);
      list.push(p);
    };

    if (viewMode === "map") {
      for (const r of activeFloorSlots) {
        for (const b of r.beds) pushIfValid(b.current_patient);
      }
    }
    for (const room of rooms) {
      for (const unit of room.units || []) {
        for (const b of unit.beds || []) pushIfValid(b.current_patient);
      }
    }
    return list;
  }, [viewMode, activeFloorSlots, rooms, hasActiveFilter, matchesPatientFilter]);

  const patientByVisitId = useMemo(() => {
    const map = new Map<number, VisiteBedPatient>();
    for (const room of rooms) {
      for (const unit of room.units || []) {
        for (const bed of unit.beds || []) {
          if (bed.current_patient) {
            map.set(bed.current_patient.visit_id, bed.current_patient);
          }
        }
      }
    }
    return map;
  }, [rooms]);

  const activePatient = selectedVisitId ? patientByVisitId.get(selectedVisitId) || null : null;
  const activePatientIndex = useMemo(() => {
    if (!selectedVisitId) return -1;
    return navigablePatients.findIndex((p) => p.visit_id === selectedVisitId);
  }, [selectedVisitId, navigablePatients]);

  const openPatientDrawer = useCallback((patient: VisiteBedPatient) => {
    setSelectedVisitId(patient.visit_id);
    setDrawerOpen(true);
  }, []);

  const handleDrawerPrev = () => {
    if (activePatientIndex > 0) {
      setSelectedVisitId(navigablePatients[activePatientIndex - 1].visit_id);
    }
  };

  const handleDrawerNext = () => {
    if (activePatientIndex >= 0 && activePatientIndex < navigablePatients.length - 1) {
      setSelectedVisitId(navigablePatients[activePatientIndex + 1].visit_id);
    }
  };

  // =========================================================================
  // Infinite Canvas Pointer Interactions: Move, 8-Way Resize, Pan & 2-Finger Pinch
  // =========================================================================
  const initPinchFromPointers = useCallback(() => {
    const pts = Array.from(activePointersRef.current.values());
    if (pts.length < 2) return;
    const [p1, p2] = pts;
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    if (dist < 4) return;
    const midClientX = (p1.x + p2.x) / 2;
    const midClientY = (p1.y + p2.y) / 2;
    const worldMid = clientToWorld(midClientX, midClientY);
    const cam = cameraRef.current;
    pinchRef.current = {
      startDist: dist,
      startMidClientX: midClientX,
      startMidClientY: midClientY,
      startCamX: cam.x,
      startCamY: cam.y,
      startZoom: cam.zoom,
      worldMidX: worldMid.x,
      worldMidY: worldMid.y,
    };
    // Cancel single-finger drag or pan when entering 2-finger pinch
    dragRef.current = null;
    panRef.current = null;
    liveGeomRef.current = null;
    setLiveGeom(null);
    setSnapGuides([]);
    setDraggingId(null);
    setIsPanning(false);
  }, [clientToWorld]);

  // Snapshot of other visible boxes on current floor for magnetic alignment snapping
  const snapTargetsRef = useRef<{ x: number; y: number; w: number; h: number }[]>([]);

  const startItemInteraction = (
    e: React.PointerEvent,
    item: EditableCanvasItem,
    action: "move" | "resize",
    dir?: ResizeDirection
  ) => {
    if (!editMode || !canEditLayout) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // If a 2nd finger touches down, transition straight into 2-finger pinch zoom!
    if (activePointersRef.current.size >= 2) {
      e.stopPropagation();
      svgRef.current?.setPointerCapture?.(e.pointerId);
      initPinchFromPointers();
      return;
    }

    e.stopPropagation();
    // Capture pointer on the stable <svg> root so pointermove never drops or jitters
    svgRef.current?.setPointerCapture?.(e.pointerId);

    // Cache sibling boxes once at drag start (zero recomputation during drag)
    const others: { x: number; y: number; w: number; h: number }[] = [];
    for (const s of activeFloorSvgs) {
      if (s.item.id !== item.id) others.push(s.item);
    }
    for (const z of activeFloorZones) {
      if (z.zone.id !== item.id) others.push(z.zone);
    }
    for (const r of activeFloorSlots) {
      if (r.slot.id !== item.id) others.push(r.slot);
    }
    snapTargetsRef.current = others;

    const worldPt = clientToWorld(e.clientX, e.clientY);
    dragRef.current = {
      action,
      dir,
      itemId: item.id,
      itemType: item.itemType,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startSvgX: worldPt.x,
      startSvgY: worldPt.y,
      origX: item.x,
      origY: item.y,
      origW: item.w,
      origH: item.h,
      moved: false,
    };
    liveGeomRef.current = null;
    setLiveGeom(null);
    setSnapGuides([]);
    setDraggingId(item.id);
    setSelectedItemId(item.id);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    cancelCameraAnimation();
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);

    if (activePointersRef.current.size >= 2) {
      initPinchFromPointers();
      return;
    }

    if (editMode) {
      setSelectedItemId(null);
    }

    // Infinite canvas: always allow single-finger / left-drag panning on empty background
    const cam = cameraRef.current;
    panRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origCamX: cam.x,
      origCamY: cam.y,
      origZoom: cam.zoom,
    };
    setIsPanning(true);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // 1. 2-Finger Pinch-to-Zoom + 2-Finger Pan (Touchscreen)
    const pinch = pinchRef.current;
    if (pinch && activePointersRef.current.size >= 2) {
      const pts = Array.from(activePointersRef.current.values());
      const [p1, p2] = pts;
      const curDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (curDist < 4) return;
      const curMidClientX = (p1.x + p2.x) / 2;
      const curMidClientY = (p1.y + p2.y) / 2;
      const el = canvasWrapRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const nextZoom = clamp(pinch.startZoom * (curDist / pinch.startDist), MIN_ZOOM, MAX_ZOOM);
      const sx = curMidClientX - rect.left;
      const sy = curMidClientY - rect.top;
      setCamera({
        x: pinch.worldMidX - sx / nextZoom,
        y: pinch.worldMidY - sy / nextZoom,
        zoom: Math.round(nextZoom * 1000) / 1000,
      });
      return;
    }

    // 2. Smooth 60fps Unbounded Item Move / 8-Direction Resize with Magnetic Snap Guides
    const d = dragRef.current;
    if (d) {
      const dist = Math.hypot(e.clientX - d.startClientX, e.clientY - d.startClientY);
      if (dist >= 2) {
        d.moved = true;
      }
      if (!d.moved) return;

      const cur = clientToWorld(e.clientX, e.clientY);
      const dx = cur.x - d.startSvgX;
      const dy = cur.y - d.startSvgY;
      const minW = d.itemType === "slot" ? MIN_SLOT_W : MIN_ZONE_W;
      const minH = d.itemType === "slot" ? MIN_SLOT_H : MIN_ZONE_H;
      const freehand = e.altKey;

      let nextX = d.origX;
      let nextY = d.origY;
      let nextW = d.origW;
      let nextH = d.origH;
      const guides: SnapGuideLine[] = [];

      if (d.action === "move") {
        let rawX = d.origX + dx;
        let rawY = d.origY + dy;

        if (!freehand) {
          // Check magnetic alignment on X (left, center, right) & Y (top, center, bottom)
          let bestDx = SNAP_THRESHOLD + 1;
          let snapGuideX: SnapGuideLine | null = null;
          let bestDy = SNAP_THRESHOLD + 1;
          let snapGuideY: SnapGuideLine | null = null;

          const xCandidates: { pos: number; isCenter: boolean }[] = [
            { pos: CANVAS_CENTER_X, isCenter: true },
          ];
          const yCandidates: { pos: number; isCenter: boolean }[] = [
            { pos: CANVAS_CENTER_Y, isCenter: true },
          ];

          for (const t of snapTargetsRef.current) {
            xCandidates.push(
              { pos: t.x, isCenter: false },
              { pos: t.x + t.w / 2, isCenter: true },
              { pos: t.x + t.w, isCenter: false }
            );
            yCandidates.push(
              { pos: t.y, isCenter: false },
              { pos: t.y + t.h / 2, isCenter: true },
              { pos: t.y + t.h, isCenter: false }
            );
          }

          const myXPoints = [
            { val: rawX, offset: 0, isCenter: false },
            { val: rawX + d.origW / 2, offset: d.origW / 2, isCenter: true },
            { val: rawX + d.origW, offset: d.origW, isCenter: false },
          ];
          for (const mp of myXPoints) {
            for (const c of xCandidates) {
              const diff = Math.abs(mp.val - c.pos);
              if (diff < bestDx) {
                bestDx = diff;
                rawX = c.pos - mp.offset;
                snapGuideX = { orientation: "v", pos: c.pos, isCenter: mp.isCenter && c.isCenter };
              }
            }
          }

          const myYPoints = [
            { val: rawY, offset: 0, isCenter: false },
            { val: rawY + d.origH / 2, offset: d.origH / 2, isCenter: true },
            { val: rawY + d.origH, offset: d.origH, isCenter: false },
          ];
          for (const mp of myYPoints) {
            for (const c of yCandidates) {
              const diff = Math.abs(mp.val - c.pos);
              if (diff < bestDy) {
                bestDy = diff;
                rawY = c.pos - mp.offset;
                snapGuideY = { orientation: "h", pos: c.pos, isCenter: mp.isCenter && c.isCenter };
              }
            }
          }

          nextX = snapGuideX ? Math.round(rawX) : snap(rawX);
          nextY = snapGuideY ? Math.round(rawY) : snap(rawY);
          if (snapGuideX) guides.push(snapGuideX);
          if (snapGuideY) guides.push(snapGuideY);
        } else {
          nextX = Math.round(rawX);
          nextY = Math.round(rawY);
        }
      } else if (d.dir) {
        const origRight = d.origX + d.origW;
        const origBottom = d.origY + d.origH;

        const snapEdge = (val: number, axis: "v" | "h") => {
          if (freehand) return Math.round(val);
          let best = SNAP_THRESHOLD + 1;
          let matched: { pos: number; isCenter: boolean } | null = null;
          const centerPos = axis === "v" ? CANVAS_CENTER_X : CANVAS_CENTER_Y;
          if (Math.abs(val - centerPos) < best) {
            best = Math.abs(val - centerPos);
            matched = { pos: centerPos, isCenter: true };
          }
          for (const t of snapTargetsRef.current) {
            const edges =
              axis === "v"
                ? [t.x, t.x + t.w / 2, t.x + t.w]
                : [t.y, t.y + t.h / 2, t.y + t.h];
            for (let i = 0; i < edges.length; i++) {
              const diff = Math.abs(val - edges[i]);
              if (diff < best) {
                best = diff;
                matched = { pos: edges[i], isCenter: i === 1 };
              }
            }
          }
          if (matched) {
            guides.push({ orientation: axis, pos: matched.pos, isCenter: matched.isCenter });
            return Math.round(matched.pos);
          }
          return snap(val);
        };

        if (d.dir.includes("e")) {
          const right = snapEdge(origRight + dx, "v");
          nextW = Math.max(minW, right - d.origX);
        }
        if (d.dir.includes("w")) {
          const left = snapEdge(d.origX + dx, "v");
          nextX = Math.min(origRight - minW, left);
          nextW = origRight - nextX;
        }
        if (d.dir.includes("s")) {
          const bottom = snapEdge(origBottom + dy, "h");
          nextH = Math.max(minH, bottom - d.origY);
        }
        if (d.dir.includes("n")) {
          const top = snapEdge(d.origY + dy, "h");
          nextY = Math.min(origBottom - minH, top);
          nextH = origBottom - nextY;
        }
      }

      const prevLive = liveGeomRef.current;
      if (
        !prevLive ||
        prevLive.x !== nextX ||
        prevLive.y !== nextY ||
        prevLive.w !== nextW ||
        prevLive.h !== nextH
      ) {
        const nextLive: LiveGeomState = {
          id: d.itemId,
          itemType: d.itemType,
          x: nextX,
          y: nextY,
          w: nextW,
          h: nextH,
        };
        liveGeomRef.current = nextLive;
        setLiveGeom(nextLive);
        setSnapGuides(guides);
      }
      return;
    }

    // 3. Single-Pointer Infinite Pan
    const p = panRef.current;
    if (p && p.pointerId === e.pointerId) {
      const dx = (e.clientX - p.startClientX) / p.origZoom;
      const dy = (e.clientY - p.startClientY) / p.origZoom;
      setCamera((prev) => ({
        ...prev,
        x: p.origCamX - dx,
        y: p.origCamY - dy,
      }));
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    activePointersRef.current.delete(e.pointerId);

    if (pinchRef.current && activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }

    const d = dragRef.current;
    if (d) {
      // Commit smooth live drag geometry once on pointerup (zero thrashing during drag!)
      const committed = liveGeomRef.current;
      if (d.moved && committed) {
        setSlotMappings((prev) => {
          const existing = prev[committed.id] || {};
          return {
            ...prev,
            [committed.id]: {
              ...existing,
              item_type: existing.item_type || committed.itemType,
              x: committed.x,
              y: committed.y,
              w: committed.w,
              h: committed.h,
            },
          };
        });
        setLayoutDirty(true);
      }
      dragRef.current = null;
      liveGeomRef.current = null;
      setLiveGeom(null);
      setSnapGuides([]);
      setDraggingId(null);
      return;
    }

    if (panRef.current && panRef.current.pointerId === e.pointerId) {
      const movedDist = Math.hypot(
        e.clientX - panRef.current.startClientX,
        e.clientY - panRef.current.startClientY
      );
      panRef.current = null;
      setIsPanning(false);

      // In normal Visite mode, clicking empty canvas background smoothly zooms back to center overview
      if (!editMode && movedDist < 4 && (selectedItemId || cameraRef.current.zoom > 1.08)) {
        setSelectedItemId(null);
        fitCanvasToContent(true);
      }
    }
  };

  // Place new custom items neatly at the center of the current viewport!
  const getViewportCenterWorld = () => {
    const cam = cameraRef.current;
    return {
      x: snap(cam.x + viewport.w / cam.zoom / 2),
      y: snap(cam.y + viewport.h / cam.zoom / 2),
    };
  };

  const handleAddCustomSlot = () => {
    const c = getViewportCenterWorld();
    const id = `CUSTOM-R-${activeFloorKey.toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
    setSlotMappings((prev) => ({
      ...prev,
      [id]: {
        item_type: "slot",
        floor: activeFloorKey,
        category: "inpatient",
        label: "Kamar Baru",
        x: c.x - 52,
        y: c.y - 40,
        w: 104,
        h: 80,
        custom: true,
      },
    }));
    setLayoutDirty(true);
    setSelectedItemId(id);
    toast({
      title: "Kotak kamar ditambahkan",
      description: "Seret pindah, tarik 4 sisi/sudut ubah ukuran, atau klik untuk petakan kamar.",
    });
  };

  const handleAddCustomZone = () => {
    const c = getViewportCenterWorld();
    const id = `CUSTOM-Z-${activeFloorKey.toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
    setSlotMappings((prev) => ({
      ...prev,
      [id]: {
        item_type: "zone",
        floor: activeFloorKey,
        category: "service",
        label: "Area Baru",
        x: c.x - 72,
        y: c.y - 36,
        w: 144,
        h: 72,
        custom: true,
      },
    }));
    setLayoutDirty(true);
    setSelectedItemId(id);
    toast({
      title: "Area baru ditambahkan",
      description: "Seret pindah, tarik 4 sisi/sudut ubah ukuran, atau klik untuk ubah nama & jenis.",
    });
  };

  const handleAddSvgItem = (payload: {
    label: string;
    svgContent: string;
    preset: "object" | "full";
    preserveAspect: boolean;
  }) => {
    const c = getViewportCenterWorld();
    const id = `CUSTOM-SVG-${activeFloorKey.toUpperCase()}-${Date.now().toString(36).slice(-4).toUpperCase()}`;
    const isFull = payload.preset === "full";
    setSlotMappings((prev) => ({
      ...prev,
      [id]: {
        item_type: "svg",
        floor: activeFloorKey,
        category: "svg",
        label: payload.label,
        svg_content: payload.svgContent,
        preserve_aspect: payload.preserveAspect,
        x: isFull ? 96 : c.x - 120,
        y: isFull ? 44 : c.y - 90,
        w: isFull ? 992 : 240,
        h: isFull ? 652 : 180,
        custom: true,
      },
    }));
    setLayoutDirty(true);
    setSelectedItemId(id);
    toast({
      title: "Elemen SVG ditambahkan",
      description: "Seret pindah, tarik 4 sisi/sudut ubah ukuran, lalu klik Simpan.",
    });
  };

  const handleClearActiveFloor = () => {
    setSlotMappings((prev) => {
      const next: Record<string, VisiteSlotMapping> = {};
      for (const [id, m] of Object.entries(prev)) {
        if (m.custom && m.floor === activeFloorKey) continue;
        next[id] = m;
      }
      for (const z of activeFloor.zones) {
        next[z.id] = { ...(next[z.id] || {}), item_type: "zone", hidden: true };
      }
      for (const s of activeFloor.slots) {
        next[s.id] = {
          ...(next[s.id] || {}),
          item_type: "slot",
          hidden: true,
          room_id: undefined,
          room_unit_id: undefined,
        };
      }
      return next;
    });
    setLayoutDirty(true);
    setSelectedItemId(null);
    toast({
      title: `Kanvas ${activeFloor.shortLabel} dikosongkan`,
      description: "Tambahkan SVG/kamar baru, atau klik Reset untuk mengembalikan standar Master Plan.",
    });
  };

  const handleResetActiveFloor = () => {
    setSlotMappings((prev) => {
      const next: Record<string, VisiteSlotMapping> = {};
      const defaultSlotIds = new Set(activeFloor.slots.map((s) => s.id));
      const defaultZoneIds = new Set(activeFloor.zones.map((z) => z.id));

      for (const [id, m] of Object.entries(prev)) {
        if (m.custom && m.floor === activeFloorKey) continue;
        if (defaultZoneIds.has(id)) continue;
        if (defaultSlotIds.has(id)) {
          const cleaned: VisiteSlotMapping = {
            room_id: m.room_id,
            room_unit_id: m.room_unit_id,
            label: m.label,
          };
          if (cleaned.room_id || cleaned.room_unit_id || cleaned.label) {
            next[id] = cleaned;
          }
          continue;
        }
        next[id] = m;
      }
      return next;
    });
    setLayoutDirty(true);
    setSelectedItemId(null);
    toast({
      title: `Tata letak ${activeFloor.shortLabel} di-reset`,
      description: "Semua area & kamar dikembalikan ke standar Master Plan. Klik Simpan untuk menyimpan.",
    });
  };

  const handleToggleEditMode = async () => {
    if (!editMode) {
      setEditMode(true);
      setViewMode("map");
      setSelectedItemId(null);
      setHoveredBed(null);
      return;
    }

    if (layoutDirty) {
      const ok = await persistMappings(
        slotMappings,
        "Tata letak denah disimpan",
        "Perubahan posisi, ukuran, elemen SVG, dan pemetaan berhasil disimpan."
      );
      if (!ok) return;
    }
    setEditMode(false);
  };

  const handleCancelEditMode = () => {
    setSlotMappings(savedMappings);
    setLayoutDirty(false);
    setEditMode(false);
    setSelectedItemId(null);
  };

  const handleSaveSlotDialog = async (itemId: string, mapping: VisiteSlotMapping | null) => {
    const nextMappings: Record<string, VisiteSlotMapping> = { ...slotMappings };
    if (mapping) {
      nextMappings[itemId] = mapping;
    } else {
      delete nextMappings[itemId];
    }

    const ok = await persistMappings(
      nextMappings,
      mapping ? "Perubahan disimpan" : "Pemetaan dilepas",
      `Pengaturan ${itemId} berhasil diperbarui.`
    );
    if (ok) {
      setMappingDialogOpen(false);
      setEditingItem(null);
    }
  };

  // Floor Management (Add / Rename / Delete Floor)
  const openCreateFloorDialog = () => {
    setFloorDialogMode("create");
    setFloorDialogTarget(null);
    setFloorDialogOpen(true);
  };

  const openEditFloorDialog = (floor: EffectiveFloor) => {
    setFloorDialogMode("edit");
    setFloorDialogTarget({
      key: floor.key,
      label: floor.label,
      shortLabel: floor.shortLabel,
      elevation: floor.elevation,
      description: floor.description,
      isCustom: floor.isCustom,
      isDefault: floor.isDefault,
    });
    setFloorDialogOpen(true);
  };

  const handleSubmitFloorDialog = async (payload: {
    shortLabel: string;
    label: string;
    elevation: string;
    description: string;
    isDefault: boolean;
  }) => {
    try {
      setSavingMapping(true);
      let nextFloors: VisiteFloorConfig[];
      let switchKey: string | null = null;

      // Clear previous default flag on all other floors if this floor is marked default
      const baseFloors = payload.isDefault
        ? floorConfigs.map((f) => ({ ...f, is_default: false }))
        : [...floorConfigs];

      if (floorDialogMode === "create") {
        const slug = payload.shortLabel
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 18);
        const newKey = `fl-${slug || "lantai"}-${Date.now().toString(36).slice(-4)}`;
        const newFloor: VisiteFloorConfig = {
          key: newKey,
          short_label: payload.shortLabel,
          label: payload.label,
          elevation: payload.elevation,
          description: payload.description,
          custom: true,
          is_default: payload.isDefault,
        };
        nextFloors = [...baseFloors, newFloor];
        switchKey = newKey;
      } else if (floorDialogTarget) {
        const existingIdx = baseFloors.findIndex((f) => f.key === floorDialogTarget.key);
        const updated: VisiteFloorConfig = {
          key: floorDialogTarget.key,
          short_label: payload.shortLabel,
          label: payload.label,
          elevation: payload.elevation,
          description: payload.description,
          custom: floorDialogTarget.isCustom,
          hidden: false,
          is_default: payload.isDefault,
        };
        if (existingIdx >= 0) {
          nextFloors = baseFloors.map((f, i) => (i === existingIdx ? updated : f));
        } else {
          nextFloors = [...baseFloors, updated];
        }
      } else {
        return;
      }

      const res = await visiteApi.saveMappings(slotMappings, nextFloors);
      const persistedFloors = res.data?.data?.floors;
      if (!Array.isArray(persistedFloors)) {
        toast({
          title: "Server backend perlu di-restart",
          description:
            "Server backend Go yang sedang berjalan belum memuat pembaruan fitur lantai. Silakan restart backend Go lalu coba simpan kembali.",
          variant: "destructive",
        });
        return;
      }

      const targetKey = switchKey || floorDialogTarget?.key || null;
      const backendSavedDefault = persistedFloors.some((f) => f.is_default);

      if (payload.isDefault && targetKey) {
        setLocalDefaultFloorKey(targetKey);
        try {
          localStorage.setItem(DEFAULT_FLOOR_STORAGE_KEY, targetKey);
        } catch {
          // ignore
        }
      } else if (!payload.isDefault && targetKey && localDefaultFloorKey === targetKey) {
        setLocalDefaultFloorKey(null);
        try {
          localStorage.removeItem(DEFAULT_FLOOR_STORAGE_KEY);
        } catch {
          // ignore
        }
      }

      setFloorConfigs(persistedFloors);
      setSavedMappings(slotMappings);
      setLayoutDirty(false);
      setFloorDialogOpen(false);
      if (switchKey) {
        setActiveFloorKey(switchKey);
        setViewMode("map");
        setEditMode(true);
        setSelectedItemId(null);
      }

      if (payload.isDefault && !backendSavedDefault) {
        toast({
          title: "Lantai default aktif (restart backend diperlukan)",
          description: `"${payload.shortLabel}" sudah menjadi default di browser ini. Restart backend Go agar berlaku untuk semua user/perangkat.`,
        });
      } else {
        toast({
          title: floorDialogMode === "create" ? "Lantai baru ditambahkan" : "Nama lantai diperbarui",
          description:
            floorDialogMode === "create"
              ? `${payload.shortLabel} siap diatur. Gunakan tombol + Kamar, + Area, atau + SVG di toolbar.`
              : `Lantai berhasil diubah menjadi "${payload.shortLabel}".`,
        });
      }
    } catch (err: any) {
      toast({
        title: "Gagal menyimpan lantai",
        description: err?.response?.data?.error || "Terjadi kesalahan saat menyimpan konfigurasi lantai.",
        variant: "destructive",
      });
    } finally {
      setSavingMapping(false);
    }
  };

  const handleDeleteFloor = async (floorKey: string, isCustom: boolean) => {
    if (effectiveFloors.length <= 1) {
      toast({
        title: "Tidak dapat menghapus",
        description: "Minimal harus ada 1 lantai aktif pada denah visite.",
        variant: "destructive",
      });
      return;
    }

    try {
      setSavingMapping(true);
      let nextFloors: VisiteFloorConfig[];
      let nextMappings: Record<string, VisiteSlotMapping> | undefined;

      if (isCustom) {
        nextFloors = floorConfigs.filter((f) => f.key !== floorKey);
        // Clean up custom elements belonging to this custom floor
        const cleanedMappings: Record<string, VisiteSlotMapping> = {};
        for (const [id, m] of Object.entries(slotMappings)) {
          if (m.floor === floorKey) continue;
          cleanedMappings[id] = m;
        }
        nextMappings = cleanedMappings;
      } else {
        const existingIdx = floorConfigs.findIndex((f) => f.key === floorKey);
        const hiddenEntry: VisiteFloorConfig = {
          key: floorKey,
          short_label: floorDialogTarget?.shortLabel || floorKey,
          label: floorDialogTarget?.label || floorKey,
          hidden: true,
        };
        if (existingIdx >= 0) {
          nextFloors = floorConfigs.map((f, i) => (i === existingIdx ? { ...f, hidden: true } : f));
        } else {
          nextFloors = [...floorConfigs, hiddenEntry];
        }
      }

      const res = await visiteApi.saveMappings(nextMappings || slotMappings, nextFloors);
      const persistedFloors = res.data?.data?.floors;
      if (!Array.isArray(persistedFloors)) {
        toast({
          title: "Server backend perlu di-restart",
          description:
            "Server backend Go yang sedang berjalan belum memuat pembaruan fitur lantai. Silakan restart backend Go lalu coba lagi.",
          variant: "destructive",
        });
        return;
      }

      if (nextMappings) {
        setSavedMappings(nextMappings);
        setSlotMappings(nextMappings);
      }
      setFloorConfigs(persistedFloors);
      setLayoutDirty(false);
      setFloorDialogOpen(false);
      setSelectedItemId(null);
      const fallback = effectiveFloors.find((f) => f.key !== floorKey);
      if (fallback) setActiveFloorKey(fallback.key);
      toast({
        title: "Lantai dihapus",
        description: "Lantai telah dihapus dari daftar tab denah.",
      });
    } catch (err: any) {
      toast({
        title: "Gagal menghapus lantai",
        description: err?.response?.data?.error || "Terjadi kesalahan saat menghapus lantai.",
        variant: "destructive",
      });
    } finally {
      setSavingMapping(false);
    }
  };

  const handleDeleteBox = async (itemId: string, isCustom: boolean) => {
    const nextMappings: Record<string, VisiteSlotMapping> = { ...slotMappings };
    if (isCustom) {
      delete nextMappings[itemId];
    } else {
      nextMappings[itemId] = {
        ...(nextMappings[itemId] || {}),
        hidden: true,
        room_id: undefined,
        room_unit_id: undefined,
      };
    }

    const ok = await persistMappings(
      nextMappings,
      "Elemen dihapus dari denah",
      isCustom
        ? "Elemen kustom telah dihapus."
        : "Elemen disembunyikan. Anda dapat mengembalikannya via Reset."
    );
    if (ok) {
      setMappingDialogOpen(false);
      setEditingItem(null);
      setSelectedItemId(null);
    }
  };

  const handleSlotNormalClick = (resolved: ResolvedSlotData) => {
    if (editMode) return;
    // Outside Edit Mode, clicking any room only zooms smoothly into it (never opens layout config modal)
    focusBoxOnCanvas(resolved.slot);
    const isMapped = Boolean(resolved.mapping?.room_id || resolved.mapping?.room_unit_id);
    if (isMapped) {
      setSelectedItemId(resolved.slot.id);
    }
  };

  const selectedSlotData = useMemo(
    () => activeFloorSlots.find((r) => r.slot.id === selectedItemId) || null,
    [activeFloorSlots, selectedItemId]
  );

  const filteredGridRooms = useMemo(() => {
    return rooms
      .map((room) => {
        const units = (room.units || [])
          .map((unit) => {
            if (!hasActiveFilter) return unit;
            const matchingBeds = (unit.beds || []).filter((b) => matchesPatientFilter(b.current_patient));
            if (matchingBeds.length === 0) return null;
            return { ...unit, beds: matchingBeds };
          })
          .filter(Boolean) as VisiteUnitData[];
        if (units.length === 0) return null;
        return { ...room, units };
      })
      .filter(Boolean) as VisiteRoomData[];
  }, [rooms, hasActiveFilter, matchesPatientFilter]);

  // Exact 1:1 Infinite Camera ViewBox matching viewport aspect ratio (zero borders, infinite grid!)
  const vbX = camera.x;
  const vbY = camera.y;
  const vbW = viewport.w / camera.zoom;
  const vbH = viewport.h / camera.zoom;

  const hasAnyDefaultItems =
    activeFloorZones.some((z) => !z.zone.isCustom) || activeFloorSlots.some((s) => !s.slot.isCustom);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#FBF9F5] text-[var(--ink)] select-none">
      {/* Slim Fullscreen Top Bar */}
      <header className="h-12 shrink-0 bg-[var(--subtle)] border-b border-[var(--line)] px-3 flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <SimpleTooltip content="Kembali ke menu SIMRS">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigate("/visits")}
              className="h-8 px-2.5 text-[12px] rounded-[5px] bg-[var(--canvas)] shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 sm:mr-1" />
              <span className="hidden sm:inline">Kembali</span>
            </Button>
          </SimpleTooltip>

          <div className="hidden md:flex items-center gap-2 pr-2 border-r border-[var(--line)]">
            <span className="text-[13.5px] font-bold tracking-[-0.015em] text-[var(--ink)]">
              Visite
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[var(--line)] bg-[var(--canvas)] px-2 py-0.5 text-[11px]">
              <span className="inline-block size-1.5 rounded-full bg-[var(--wa)]" />
              <span className="font-mono font-semibold text-[var(--ink)]">
                {globalStats.visited}/{globalStats.occupied}
              </span>
            </span>
          </div>

          <div className="inline-flex items-center rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] p-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {effectiveFloors.map((floor) => {
              const active = activeFloor.key === floor.key && viewMode === "map";
              const st = floorStatsMap[floor.key] || { mapped: 0, occupied: 0, unvisited: 0 };
              return (
                <div
                  key={floor.key}
                  className={cn(
                    "inline-flex items-center rounded-[4px] transition-colors",
                    active
                      ? "bg-[var(--wa)] text-white"
                      : "text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--hover)]"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFloorKey(floor.key);
                      setViewMode("map");
                      setSelectedItemId(null);
                    }}
                    className="inline-flex items-center gap-1.5 pl-2.5 pr-2 py-1 text-[11.5px] font-medium whitespace-nowrap"
                  >
                    {floor.isDefault && (
                      <Star
                        className={cn(
                          "h-3 w-3 shrink-0",
                          active ? "fill-white/90 text-white" : "fill-[var(--wa)]/20 text-[var(--wa)]"
                        )}
                        aria-label="Lantai default"
                      />
                    )}
                    <span>{floor.shortLabel}</span>
                    {st.occupied > 0 && (
                      <span
                        className={cn(
                          "rounded-[3px] px-1 py-0 text-[10px] font-mono font-semibold",
                          active
                            ? "bg-white/20 text-white"
                            : st.unvisited > 0
                              ? "bg-amber-100 text-amber-800"
                              : "bg-[var(--wa-tint)] text-[var(--wa)]"
                        )}
                      >
                        {st.occupied}
                      </span>
                    )}
                  </button>
                  {canEditLayout && active && (
                    <SimpleTooltip content={`Edit nama ${floor.shortLabel}`}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditFloorDialog(floor);
                        }}
                        className="pr-1.5 pl-0.5 py-1 text-white/80 hover:text-white transition-colors"
                        aria-label={`Edit nama ${floor.shortLabel}`}
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    </SimpleTooltip>
                  )}
                </div>
              );
            })}
            {canEditLayout && (
              <SimpleTooltip content="Tambah Lantai Baru">
                <button
                  type="button"
                  onClick={openCreateFloorDialog}
                  className="inline-flex items-center justify-center h-6 w-6 ml-0.5 rounded-[4px] text-[var(--ink-2)] hover:text-[var(--wa)] hover:bg-[var(--wa-tint)] transition-colors shrink-0"
                  aria-label="Tambah Lantai Baru"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </SimpleTooltip>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {currentEmployeeId && (
            <button
              type="button"
              onClick={() => setOnlyMyPatients((v) => !v)}
              className={cn(
                "hidden lg:inline-flex items-center gap-1 h-8 rounded-[5px] border px-2.5 text-[11.5px] font-medium transition-colors",
                onlyMyPatients
                  ? "border-[var(--wa)] bg-[var(--wa-tint)] text-[var(--wa)]"
                  : "border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]"
              )}
            >
              <UserCheck className="h-3.5 w-3.5" />
              <span>Pasien Saya</span>
              <span className="font-mono text-[10.5px]">({globalStats.myPatients})</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setOnlyUnvisited((v) => !v)}
            className={cn(
              "hidden md:inline-flex items-center gap-1 h-8 rounded-[5px] border px-2.5 text-[11.5px] font-medium transition-colors",
              onlyUnvisited
                ? "border-amber-400 bg-amber-50 text-amber-800"
                : "border-[var(--line)] bg-[var(--canvas)] text-[var(--ink-2)] hover:text-[var(--ink)]"
            )}
          >
            <Clock className="h-3.5 w-3.5" />
            <span>Belum Visite</span>
            <span className="font-mono text-[10.5px]">({globalStats.unvisited})</span>
          </button>

          <div className="relative w-[150px] xl:w-[190px] hidden sm:block">
            <Search className="h-3.5 w-3.5 text-[var(--ink-3)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari pasien, RM..."
              className="h-8 pl-8 pr-6 text-[12px] rounded-[5px] bg-[var(--canvas)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--ink-3)] hover:text-[var(--ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex items-center rounded-[5px] border border-[var(--line)] bg-[var(--canvas)] p-0.5">
            <SimpleTooltip content="Denah Klinik">
              <button
                type="button"
                onClick={() => setViewMode("map")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-[4px] px-2 py-1 text-[11.5px] font-medium transition-colors",
                  viewMode === "map"
                    ? "bg-[var(--subtle)] text-[var(--ink)] shadow-xs"
                    : "text-[var(--ink-3)] hover:text-[var(--ink)]"
                )}
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Denah</span>
              </button>
            </SimpleTooltip>
            <SimpleTooltip content="Grid Kamar">
              <button
                type="button"
                onClick={() => {
                  setViewMode("grid");
                  setEditMode(false);
                }}
                className={cn(
                  "inline-flex items-center gap-1 rounded-[4px] px-2 py-1 text-[11.5px] font-medium transition-colors",
                  viewMode === "grid"
                    ? "bg-[var(--subtle)] text-[var(--ink)] shadow-xs"
                    : "text-[var(--ink-3)] hover:text-[var(--ink)]"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Grid</span>
              </button>
            </SimpleTooltip>
          </div>

          {canEditLayout && viewMode === "map" && (
            <Button
              type="button"
              variant={editMode ? "brand" : "outline"}
              size="sm"
              disabled={savingMapping}
              onClick={handleToggleEditMode}
              className={cn("h-8 px-2.5 text-[11.5px] rounded-[5px]", !editMode && "bg-[var(--canvas)]")}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 mr-1" />
              <span>{editMode ? (layoutDirty ? "Simpan & Selesai" : "Selesai") : "Atur Denah"}</span>
            </Button>
          )}

          <SimpleTooltip content="Segarkan data visite">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 w-8 p-0 rounded-[5px] bg-[var(--canvas)]"
              onClick={() => {
                fetchBoard(true);
                fitCanvasToContent(true);
              }}
              disabled={refreshing || loading}
            >
              <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
            </Button>
          </SimpleTooltip>
        </div>
      </header>

      {/* Compact Single-Row Icon-Only Admin Edit Toolbar */}
      {editMode && viewMode === "map" && (
        <div className="h-10 shrink-0 bg-[var(--wa-tint)] border-b border-[var(--wa)]/25 px-3 flex items-center justify-between gap-3 text-[12px] z-10">
          <div className="flex items-center gap-2 text-[var(--ink)] min-w-0">
            <Move className="h-3.5 w-3.5 text-[var(--wa)] shrink-0" />
            <span className="truncate text-[11.5px]">
              <strong className="font-semibold">Editor Denah:</strong> Klik pilih/geser · 2× klik atur · <kbd className="rounded bg-white/80 border border-[var(--line)] px-1 text-[10px] font-mono">Ctrl+C/V</kbd> salin · <kbd className="rounded bg-white/80 border border-[var(--line)] px-1 text-[10px] font-mono">Del</kbd> hapus
            </span>
            {layoutDirty && (
              <span className="shrink-0 rounded-[4px] bg-amber-100 border border-amber-300 px-1.5 py-0.2 text-[10px] font-semibold text-amber-800">
                Belum disimpan
              </span>
            )}
          </div>

          {/* Icon-only action cluster */}
          <div className="flex items-center gap-1 shrink-0">
            <SimpleTooltip content="Tambah Kamar Pasien">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleAddCustomSlot}
                className="h-7 w-7 rounded-[5px] bg-[var(--canvas)]"
                aria-label="Tambah Kamar Pasien"
              >
                <Plus className="h-3.5 w-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="Tambah Area Umum (Koridor / Nurse Station / Poli / dll.)">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleAddCustomZone}
                className="h-7 w-7 rounded-[5px] bg-[var(--canvas)]"
                aria-label="Tambah Area Umum"
              >
                <SquarePlus className="h-3.5 w-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="Tambah Elemen / Upload Denah SVG">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setAddSvgOpen(true)}
                className="h-7 w-7 rounded-[5px] bg-[var(--canvas)] border-[var(--wa)]/40 text-[var(--wa)] hover:bg-[var(--wa-tint)]"
                aria-label="Tambah SVG"
              >
                <ImagePlus className="h-3.5 w-3.5" />
              </Button>
            </SimpleTooltip>

            <div className="h-4 w-px bg-[var(--wa)]/20 mx-0.5" />

            <SimpleTooltip
              content={
                selectedEditableItem
                  ? `Hapus Terpilih (${selectedEditableItem.defaultLabel})`
                  : "Pilih kotak/area untuk menghapus"
              }
            >
              <span tabIndex={0}>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled={!selectedEditableItem}
                  onClick={() => selectedEditableItem && deleteItemInDraft(selectedEditableItem)}
                  className="h-7 w-7 rounded-[5px] bg-[var(--canvas)] text-rose-700 border-rose-200 hover:bg-rose-50 disabled:opacity-40"
                  aria-label="Hapus Terpilih"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </span>
            </SimpleTooltip>
            <SimpleTooltip content="Kosongkan Kanvas Lantai Ini">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleClearActiveFloor}
                className="h-7 w-7 rounded-[5px] bg-[var(--canvas)]"
                aria-label="Kosongkan Lantai"
              >
                <Eraser className="h-3.5 w-3.5" />
              </Button>
            </SimpleTooltip>
            <SimpleTooltip content="Reset Tata Letak ke Master Plan">
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={handleResetActiveFloor}
                className="h-7 w-7 rounded-[5px] bg-[var(--canvas)]"
                aria-label="Reset Lantai"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </SimpleTooltip>

            {layoutDirty && (
              <>
                <div className="h-4 w-px bg-[var(--wa)]/20 mx-0.5" />
                <SimpleTooltip content="Batalkan Perubahan">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={savingMapping}
                    onClick={handleCancelEditMode}
                    className="h-7 w-7 rounded-[5px] bg-[var(--canvas)]"
                    aria-label="Batalkan Perubahan"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </SimpleTooltip>
                <SimpleTooltip content="Simpan Perubahan Denah">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    disabled={savingMapping}
                    onClick={() =>
                      persistMappings(
                        slotMappings,
                        "Tata letak tersimpan",
                        "Semua perubahan posisi, ukuran, dan SVG berhasil disimpan."
                      )
                    }
                    className="h-7 w-7 rounded-[5px] bg-[var(--canvas)] border-[var(--wa)]/40 text-[var(--wa)] hover:bg-[var(--wa-tint)]"
                    aria-label="Simpan Perubahan"
                  >
                    <Save className="h-3.5 w-3.5" />
                  </Button>
                </SimpleTooltip>
              </>
            )}
          </div>
        </div>
      )}

      {/* Main Full-Viewport Infinite Grid Canvas */}
      {loading ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-2 text-[13px] text-[var(--ink-3)]">
          <RefreshCw className="h-5 w-5 animate-spin text-[var(--wa)]" />
          <span>Memuat denah & status bed rawat inap...</span>
        </div>
      ) : viewMode === "map" ? (
        <div
          ref={canvasWrapRef}
          className="flex-1 min-h-0 relative overflow-hidden bg-[#FBF9F5]"
        >
          <svg
            ref={svgRef}
            viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
            className={cn(
              "w-full h-full block touch-none",
              isPanning ? "cursor-grabbing" : "cursor-grab"
            )}
            onPointerDown={handleCanvasPointerDown}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerCancel={handleCanvasPointerUp}
            role="img"
            aria-label={`Denah ${activeFloor.label} Klinik Rawat Inap Utama Muhammadiyah Kedungadem`}
          >
            <defs>
              {/* Infinite Minor + Major Architectural Grid */}
              <pattern id="visite-grid-minor" width="24" height="24" patternUnits="userSpaceOnUse">
                <path
                  d="M 24 0 L 0 0 0 24"
                  fill="none"
                  stroke={editMode ? "#E6E1D7" : "#EFECE5"}
                  strokeWidth={0.75 / Math.max(0.5, Math.min(1.5, camera.zoom))}
                />
              </pattern>
              <pattern id="visite-grid-major" width="120" height="120" patternUnits="userSpaceOnUse">
                <rect width="120" height="120" fill="url(#visite-grid-minor)" />
                <path
                  d="M 120 0 L 0 0 0 120"
                  fill="none"
                  stroke={editMode ? "#CFC8BC" : "#E2DDD2"}
                  strokeWidth={1.15 / Math.max(0.5, Math.min(1.5, camera.zoom))}
                />
              </pattern>
            </defs>

            {/* Infinite Grid Surface covering 100% of Viewport at any Pan / Zoom */}
            <rect
              x={vbX - 120}
              y={vbY - 120}
              width={vbW + 240}
              height={vbH + 240}
              fill="url(#visite-grid-major)"
            />

            {/* Thicker Center Axis Lines (Garis Tengah Kanvas Lebih Tebal) */}
            <g pointerEvents="none">
              <line
                x1={CANVAS_CENTER_X}
                y1={vbY - 120}
                x2={CANVAS_CENTER_X}
                y2={vbY + vbH + 120}
                stroke={editMode ? "#B5ADA0" : "#D6CFC3"}
                strokeWidth={2.2 / Math.max(0.4, Math.min(2, camera.zoom))}
              />
              <line
                x1={vbX - 120}
                y1={CANVAS_CENTER_Y}
                x2={vbX + vbW + 120}
                y2={CANVAS_CENTER_Y}
                stroke={editMode ? "#B5ADA0" : "#D6CFC3"}
                strokeWidth={2.2 / Math.max(0.4, Math.min(2, camera.zoom))}
              />
              <circle
                cx={CANVAS_CENTER_X}
                cy={CANVAS_CENTER_Y}
                r={3.5 / Math.max(0.5, Math.min(1.8, camera.zoom))}
                fill={editMode ? "#059669" : "#BDB5A8"}
              />
            </g>

            {/* Optional Reference Landmarks (West Road + Floor Title + North Compass) */}
            {hasAnyDefaultItems && (
              <g pointerEvents="none">
                <rect
                  x="18"
                  y="36"
                  width="56"
                  height="668"
                  rx="4"
                  fill="#ECE8E0"
                  stroke="#D8D3C8"
                  strokeWidth="1"
                />
                <line
                  x1="46"
                  y1="52"
                  x2="46"
                  y2="688"
                  stroke="#C9C3B7"
                  strokeWidth="1.2"
                  strokeDasharray="8 8"
                />
                <text
                  x="46"
                  y="370"
                  textAnchor="middle"
                  fill="#78716C"
                  fontSize="11"
                  fontWeight="600"
                  letterSpacing="2.2"
                  transform="rotate(-90 46 370)"
                >
                  JL. RAYA KEDUNGADEM — POHWATES
                </text>

                <text
                  x="100"
                  y="24"
                  fill="#57534E"
                  fontSize="11"
                  fontWeight="700"
                  letterSpacing="0.8"
                >
                  KLINIK RAWAT INAP UTAMA MUHAMMADIYAH KEDUNGADEM · {activeFloor.label.toUpperCase()}
                  {activeFloor.elevation ? ` (${activeFloor.elevation})` : ""}
                </text>

                <g transform="translate(1078, 19)">
                  <circle cx="0" cy="0" r="12" fill="#FFFFFF" stroke="#D6D1C7" strokeWidth="1" />
                  <path d="M 0 -7 L 3.5 3 L 0 0.8 L -3.5 3 Z" fill="#059669" />
                  <text x="0" y="9.5" textAnchor="middle" fill="#57534E" fontSize="6.5" fontWeight="700">
                    U
                  </text>
                </g>
              </g>
            )}

            {/* Layer 1: Custom Uploaded / Pasted SVG Elements */}
            {activeFloorSvgs.map((rs) => {
              const { item: baseItem, dataUri, label, preserveAspect } = rs;
              const item =
                liveGeom && liveGeom.id === baseItem.id
                  ? { ...baseItem, x: liveGeom.x, y: liveGeom.y, w: liveGeom.w, h: liveGeom.h }
                  : baseItem;
              const isSelected = selectedItemId === item.id;
              const isDragging = draggingId === item.id;
              const isHovered = hoveredEditId === item.id;

              return (
                <g
                  key={item.id}
                  className={editMode ? "cursor-move" : undefined}
                  pointerEvents={editMode ? "auto" : "none"}
                  onPointerDown={editMode ? (e) => startItemInteraction(e, item, "move") : undefined}
                  onDoubleClick={
                    editMode
                      ? (e) => {
                          e.stopPropagation();
                          setEditingItem(item);
                          setMappingDialogOpen(true);
                        }
                      : undefined
                  }
                  onMouseEnter={editMode ? () => setHoveredEditId(item.id) : undefined}
                  onMouseLeave={editMode ? () => setHoveredEditId((prev) => (prev === item.id ? null : prev)) : undefined}
                >
                  <image
                    href={dataUri}
                    x={item.x}
                    y={item.y}
                    width={item.w}
                    height={item.h}
                    preserveAspectRatio={preserveAspect ? "xMidYMid meet" : "none"}
                  />

                  {editMode && (
                    <rect
                      x={item.x}
                      y={item.y}
                      width={item.w}
                      height={item.h}
                      rx="3"
                      fill="transparent"
                      stroke={isDragging || isSelected ? "#059669" : isHovered ? "#10B981" : "#A8A29E"}
                      strokeWidth={isDragging || isSelected ? 1.8 : 1}
                      strokeDasharray={isDragging || isSelected ? undefined : "4 3"}
                    />
                  )}

                  {editMode && (isSelected || isHovered || isDragging) && (
                    <g pointerEvents="none">
                      <rect
                        x={item.x}
                        y={item.y - 18}
                        width={Math.max(96, label.length * 5.8 + 20)}
                        height={15}
                        rx="3"
                        fill="#181715"
                      />
                      <text
                        x={item.x + 6}
                        y={item.y - 7.5}
                        fill="#FFFFFF"
                        fontSize="8"
                        fontFamily="monospace"
                      >
                        {isDragging
                          ? `${Math.round(item.x)},${Math.round(item.y)} · ${Math.round(item.w)}×${Math.round(item.h)}`
                          : `SVG: ${truncateText(label, 24)}`}
                      </text>
                    </g>
                  )}

                  {editMode && (
                    <ResizeHandles8Way
                      x={item.x}
                      y={item.y}
                      w={item.w}
                      h={item.h}
                      showVisual={isSelected || isHovered || isDragging}
                      showDelete={isSelected}
                      active={isDragging}
                      onStartResize={(e, dir) => startItemInteraction(e, item, "resize", dir)}
                      onQuickDelete={(e) => {
                        e.stopPropagation();
                        deleteItemInDraft(item);
                      }}
                    />
                  )}
                </g>
              );
            })}

            {/* Layer 2: Architectural Zones */}
            {activeFloorZones.map((rz) => {
              const { zone: baseZone, kind, label, sublabel } = rz;
              const zone =
                liveGeom && liveGeom.id === baseZone.id
                  ? { ...baseZone, x: liveGeom.x, y: liveGeom.y, w: liveGeom.w, h: liveGeom.h }
                  : baseZone;
              const pal = getZonePalette(kind);
              const cx = zone.x + zone.w / 2;
              const cy = zone.y + zone.h / 2;
              const compact = zone.h < 45 || zone.w < 75;
              const isSelected = selectedItemId === zone.id;
              const isDragging = draggingId === zone.id;
              const isHovered = hoveredEditId === zone.id;

              return (
                <g
                  key={zone.id}
                  className={editMode ? "cursor-move" : undefined}
                  pointerEvents={editMode ? "auto" : "none"}
                  onPointerDown={editMode ? (e) => startItemInteraction(e, zone, "move") : undefined}
                  onDoubleClick={
                    editMode
                      ? (e) => {
                          e.stopPropagation();
                          setEditingItem(zone);
                          setMappingDialogOpen(true);
                        }
                      : undefined
                  }
                  onMouseEnter={editMode ? () => setHoveredEditId(zone.id) : undefined}
                  onMouseLeave={editMode ? () => setHoveredEditId((prev) => (prev === zone.id ? null : prev)) : undefined}
                >
                  <rect
                    x={zone.x}
                    y={zone.y}
                    width={zone.w}
                    height={zone.h}
                    rx="4"
                    fill={pal.fill}
                    stroke={
                      editMode && (isDragging || isSelected)
                        ? "#059669"
                        : editMode && isHovered
                          ? "#10B981"
                          : pal.stroke
                    }
                    strokeWidth={editMode && (isDragging || isSelected) ? 1.8 : editMode && isHovered ? 1.4 : 1}
                    strokeDasharray={
                      editMode && (isDragging || isSelected) ? undefined : pal.dashed ? "4 3" : undefined
                    }
                  />
                  <text
                    x={cx}
                    y={sublabel && !compact ? cy - 4 : cy + 3}
                    textAnchor="middle"
                    fill={pal.text}
                    fontSize={compact ? "9" : kind === "corridor" ? "9.5" : "10.5"}
                    fontWeight={kind === "nurse" || kind === "corridor" ? "700" : "600"}
                    letterSpacing={kind === "corridor" ? "1.2" : "0"}
                    pointerEvents="none"
                  >
                    {truncateText(label, Math.max(4, Math.floor(zone.w / 6.2)))}
                  </text>
                  {sublabel && !compact && (
                    <text
                      x={cx}
                      y={cy + 10}
                      textAnchor="middle"
                      fill={pal.sub}
                      fontSize="8.5"
                      pointerEvents="none"
                    >
                      {truncateText(sublabel, Math.max(4, Math.floor(zone.w / 5.5)))}
                    </text>
                  )}

                  {editMode && isDragging && (
                    <g pointerEvents="none">
                      <rect x={zone.x} y={zone.y - 18} width={96} height={15} rx="3" fill="#181715" />
                      <text
                        x={zone.x + 48}
                        y={zone.y - 7.5}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="8"
                        fontFamily="monospace"
                      >
                        {Math.round(zone.x)},{Math.round(zone.y)} · {Math.round(zone.w)}×{Math.round(zone.h)}
                      </text>
                    </g>
                  )}

                  {editMode && (
                    <ResizeHandles8Way
                      x={zone.x}
                      y={zone.y}
                      w={zone.w}
                      h={zone.h}
                      showVisual={isSelected || isHovered || isDragging}
                      showDelete={isSelected}
                      active={isDragging}
                      onStartResize={(e, dir) => startItemInteraction(e, zone, "resize", dir)}
                      onQuickDelete={(e) => {
                        e.stopPropagation();
                        deleteItemInDraft(zone);
                      }}
                    />
                  )}
                </g>
              );
            })}

            {/* Layer 3: Interactive Patient Room Slots */}
            {activeFloorSlots.map((resolved) => {
              const { slot: baseSlot, mapping, displayName, beds, occupiedCount, unvisitedCount } = resolved;
              const slot =
                liveGeom && liveGeom.id === baseSlot.id
                  ? { ...baseSlot, x: liveGeom.x, y: liveGeom.y, w: liveGeom.w, h: liveGeom.h }
                  : baseSlot;
              const isMapped = Boolean(mapping?.room_id || mapping?.room_unit_id);
              const isSelected = selectedItemId === slot.id;
              const isDragging = draggingId === slot.id;
              const isHovered = hoveredEditId === slot.id;

              let boxFill = "#F5F2EC";
              let boxStroke = "#C9C3B7";
              let boxStrokeWidth = 1;
              let strokeDasharray: string | undefined = "4 3";

              if (editMode) {
                boxFill = isDragging ? "#D1FAE5" : isMapped ? "#ECFDF5" : "#FFFBEB";
                boxStroke =
                  isDragging || isSelected
                    ? "#047857"
                    : isHovered
                      ? "#059669"
                      : isMapped
                        ? "#059669"
                        : "#D97706";
                boxStrokeWidth = isDragging || isSelected ? 2 : 1.3;
                strokeDasharray = isMapped || isSelected || isDragging ? undefined : "4 3";
              } else if (isMapped) {
                boxFill = "#FFFFFF";
                boxStroke = isSelected
                  ? "#059669"
                  : unvisitedCount > 0
                    ? "#D97706"
                    : occupiedCount > 0
                      ? "#059669"
                      : "#CFC9BE";
                boxStrokeWidth = isSelected ? 2 : 1.25;
                strokeDasharray = undefined;
              }

              const padX = 5;
              const headerH = slot.h >= 72 ? 21 : 16;
              const innerW = Math.max(18, slot.w - padX * 2);
              const innerH = Math.max(16, slot.h - headerH - 5);
              const bedCount = beds.length;
              const maxVisibleBeds = Math.min(
                bedCount,
                Math.max(2, Math.floor(innerW / 20) * Math.max(1, Math.floor(innerH / 18)))
              );
              const visibleBeds = beds.slice(0, maxVisibleBeds);
              const overflowBeds = bedCount - visibleBeds.length;

              const cols =
                visibleBeds.length <= 1
                  ? 1
                  : innerW >= 110
                    ? Math.min(visibleBeds.length, Math.max(2, Math.floor(innerW / 32)))
                    : innerW >= 58
                      ? 2
                      : 1;
              const rows = Math.max(1, Math.ceil(visibleBeds.length / cols));
              const gap = 3;
              const chipW = Math.min(44, Math.max(18, (innerW - gap * (cols - 1)) / cols));
              const chipH = Math.min(26, Math.max(15, (innerH - gap * (rows - 1)) / rows));
              const totalGridW = cols * chipW + (cols - 1) * gap;
              const gridStartX = slot.x + (slot.w - totalGridW) / 2;
              const gridStartY =
                slot.y + headerH + Math.max(2, (innerH - (rows * chipH + (rows - 1) * gap)) / 2);

              const maxLabelChars = Math.max(4, Math.floor((slot.w - 8) / 5.6));

              return (
                <g
                  key={slot.id}
                  className={editMode ? "cursor-move" : isMapped || canEditLayout ? "cursor-pointer" : "cursor-default"}
                  onPointerDown={
                    editMode
                      ? (e) => startItemInteraction(e, slot, "move")
                      : (e) => {
                          // Prevent <svg> pan pointerCapture from swallowing room click
                          if (activePointersRef.current.size === 0) {
                            e.stopPropagation();
                          }
                        }
                  }
                  onDoubleClick={
                    editMode
                      ? (e) => {
                          e.stopPropagation();
                          setEditingItem(slot);
                          setMappingDialogOpen(true);
                        }
                      : undefined
                  }
                  onMouseEnter={editMode ? () => setHoveredEditId(slot.id) : undefined}
                  onMouseLeave={editMode ? () => setHoveredEditId((prev) => (prev === slot.id ? null : prev)) : undefined}
                  onClick={!editMode ? () => handleSlotNormalClick(resolved) : undefined}
                >
                  <rect
                    x={slot.x}
                    y={slot.y}
                    width={slot.w}
                    height={slot.h}
                    rx="5"
                    fill={boxFill}
                    stroke={boxStroke}
                    strokeWidth={boxStrokeWidth}
                    strokeDasharray={strokeDasharray}
                  />

                  {isMapped && !editMode && (
                    <line
                      x1={slot.x + 1}
                      y1={slot.y + headerH}
                      x2={slot.x + slot.w - 1}
                      y2={slot.y + headerH}
                      stroke="#ECE8E0"
                      strokeWidth="0.9"
                    />
                  )}

                  <text
                    x={slot.x + slot.w / 2}
                    y={slot.y + (isMapped && !editMode ? headerH - 5.5 : slot.h / 2 - (editMode ? 3 : 2))}
                    textAnchor="middle"
                    fill={isMapped ? "#181715" : "#78716C"}
                    fontSize={slot.w < 70 ? "8.5" : "9.5"}
                    fontWeight={isMapped ? "700" : "600"}
                    pointerEvents="none"
                  >
                    {truncateText(displayName, maxLabelChars)}
                  </text>

                  {editMode ? (
                    <>
                      <text
                        x={slot.x + slot.w / 2}
                        y={slot.y + slot.h / 2 + 10}
                        textAnchor="middle"
                        fill={isMapped ? "#047857" : "#B45309"}
                        fontSize="7.8"
                        fontWeight="600"
                        pointerEvents="none"
                      >
                        {isMapped ? `${beds.length} bed` : "+ Petakan"}
                      </text>

                      {isDragging && (
                        <g pointerEvents="none">
                          <rect x={slot.x} y={slot.y - 18} width={96} height={15} rx="3" fill="#181715" />
                          <text
                            x={slot.x + 48}
                            y={slot.y - 7.5}
                            textAnchor="middle"
                            fill="#FFFFFF"
                            fontSize="8"
                            fontFamily="monospace"
                          >
                            {Math.round(slot.x)},{Math.round(slot.y)} · {Math.round(slot.w)}×{Math.round(slot.h)}
                          </text>
                        </g>
                      )}

                      <ResizeHandles8Way
                        x={slot.x}
                        y={slot.y}
                        w={slot.w}
                        h={slot.h}
                        showVisual={isSelected || isHovered || isDragging}
                        showDelete={isSelected}
                        active={isDragging}
                        onStartResize={(e, dir) => startItemInteraction(e, slot, "resize", dir)}
                        onQuickDelete={(e) => {
                          e.stopPropagation();
                          deleteItemInDraft(slot);
                        }}
                      />
                    </>
                  ) : !isMapped ? (
                    <text
                      x={slot.x + slot.w / 2}
                      y={slot.y + slot.h / 2 + 11}
                      textAnchor="middle"
                      fill="#A8A29E"
                      fontSize="7.5"
                      pointerEvents="none"
                    >
                      Belum dipetakan
                    </text>
                  ) : beds.length === 0 ? (
                    <text
                      x={slot.x + slot.w / 2}
                      y={slot.y + headerH + innerH / 2 + 3}
                      textAnchor="middle"
                      fill="#A8A29E"
                      fontSize="8"
                      pointerEvents="none"
                    >
                      0 bed
                    </text>
                  ) : (
                    visibleBeds.map((bed, idx) => {
                      const col = idx % cols;
                      const row = Math.floor(idx / cols);
                      const bx = gridStartX + col * (chipW + gap);
                      const by = gridStartY + row * (chipH + gap);
                      const pat = bed.current_patient;
                      const isOccupied = Boolean(pat);
                      const isMatch = !hasActiveFilter || (pat ? matchesPatientFilter(pat) : false);
                      const isMyDoc = Boolean(pat && currentEmployeeId && pat.doctor_id === currentEmployeeId);
                      const hasAlert = Boolean(pat && (pat.allergy_count > 0 || pat.has_vital_alert));

                      let chipFill = "#FFFFFF";
                      let chipStroke = "#D6D1C7";
                      let chipText = "#78716C";
                      let chipStrokeW = 1;

                      if (isOccupied && pat) {
                        if (pat.visited_today) {
                          chipFill = "#059669";
                          chipStroke = "#047857";
                          chipText = "#FFFFFF";
                        } else {
                          chipFill = "#FEF3C7";
                          chipStroke = isMyDoc ? "#B45309" : "#D97706";
                          chipText = "#92400E";
                          chipStrokeW = isMyDoc ? 1.6 : 1.1;
                        }
                      }

                      const bedLabel = truncateText(
                        (bed.bed_number || `${idx + 1}`).replace(/^BED[\s-]*/i, ""),
                        chipW < 26 ? 3 : 5
                      );

                      return (
                        <g
                          key={bed.id}
                          opacity={isMatch ? 1 : 0.22}
                          className={isOccupied ? "cursor-pointer" : "cursor-default"}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            focusBoxOnCanvas(slot);
                            setSelectedItemId(slot.id);
                            if (pat) {
                              openPatientDrawer(pat);
                            }
                          }}
                          onMouseEnter={() => {
                            if (pat) setHoveredBed({ bed, roomLabel: displayName });
                          }}
                          onMouseLeave={() => setHoveredBed(null)}
                        >
                          <rect
                            x={bx}
                            y={by}
                            width={chipW}
                            height={chipH}
                            rx="3.5"
                            fill={chipFill}
                            stroke={chipStroke}
                            strokeWidth={chipStrokeW}
                          />
                          <text
                            x={bx + chipW / 2}
                            y={by + chipH / 2 + 3}
                            textAnchor="middle"
                            fill={chipText}
                            fontSize={chipW < 26 ? "8" : "9"}
                            fontWeight="700"
                            pointerEvents="none"
                          >
                            {bedLabel}
                          </text>
                          {hasAlert && (
                            <circle
                              cx={bx + chipW - 3}
                              cy={by + 3}
                              r="2.8"
                              fill="#E11D48"
                              stroke="#FFFFFF"
                              strokeWidth="0.9"
                              pointerEvents="none"
                            />
                          )}
                        </g>
                      );
                    })
                  )}

                  {isMapped && !editMode && overflowBeds > 0 && (
                    <text
                      x={slot.x + slot.w - 4}
                      y={slot.y + slot.h - 4}
                      textAnchor="end"
                      fill="#57534E"
                      fontSize="7.5"
                      fontWeight="700"
                      pointerEvents="none"
                    >
                      +{overflowBeds}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Layer 4: Live Magnetic Snap & Center Alignment Guide Lines */}
            {editMode && snapGuides.length > 0 && (
              <g pointerEvents="none">
                {snapGuides.map((g, idx) =>
                  g.orientation === "v" ? (
                    <line
                      key={`v-${idx}`}
                      x1={g.pos}
                      y1={vbY - 120}
                      x2={g.pos}
                      y2={vbY + vbH + 120}
                      stroke={g.isCenter ? "#E11D48" : "#059669"}
                      strokeWidth={(g.isCenter ? 2 : 1.3) / Math.max(0.4, Math.min(2, camera.zoom))}
                      strokeDasharray={g.isCenter ? undefined : "5 3"}
                    />
                  ) : (
                    <line
                      key={`h-${idx}`}
                      x1={vbX - 120}
                      y1={g.pos}
                      x2={vbX + vbW + 120}
                      y2={g.pos}
                      stroke={g.isCenter ? "#E11D48" : "#059669"}
                      strokeWidth={(g.isCenter ? 2 : 1.3) / Math.max(0.4, Math.min(2, camera.zoom))}
                      strokeDasharray={g.isCenter ? undefined : "5 3"}
                    />
                  )
                )}
              </g>
            )}
          </svg>

          {/* Floating Bottom-Left: Zoom Controls + Legend */}
          <div className="absolute left-3 bottom-3 z-20 flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-[6px] border border-[var(--line-strong)] bg-[var(--canvas)]/95 backdrop-blur-xs shadow-xs overflow-hidden">
              <SimpleTooltip content="Perkecil (Ctrl + Scroll / Cubit 2 Jari)">
                <button
                  type="button"
                  onClick={() => zoomAtCenter(1 / 1.2, true)}
                  className="h-7 w-7 flex items-center justify-center text-[var(--ink-2)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
              </SimpleTooltip>
              <SimpleTooltip content="Set 100%">
                <button
                  type="button"
                  onClick={() => zoomAtCenter(1, false)}
                  className="px-2 h-7 text-[11px] font-mono text-[var(--ink)] border-x border-[var(--line)] hover:bg-[var(--hover)]"
                >
                  {Math.round(camera.zoom * 100)}%
                </button>
              </SimpleTooltip>
              <SimpleTooltip content="Perbesar (Ctrl + Scroll / Cubit 2 Jari)">
                <button
                  type="button"
                  onClick={() => zoomAtCenter(1.2, true)}
                  className="h-7 w-7 flex items-center justify-center text-[var(--ink-2)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </SimpleTooltip>
              <SimpleTooltip content="Paskan seluruh denah ke layar">
                <button
                  type="button"
                  onClick={() => fitCanvasToContent(true)}
                  className="h-7 px-2 flex items-center justify-center text-[11px] text-[var(--ink-2)] border-l border-[var(--line)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
                >
                  <Maximize2 className="h-3 w-3" />
                </button>
              </SimpleTooltip>
            </div>

            <div className="hidden md:inline-flex items-center gap-3 rounded-[6px] border border-[var(--line)] bg-[var(--canvas)]/95 backdrop-blur-xs px-3 h-7 text-[11px] text-[var(--ink-2)] shadow-xs">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-[2px] bg-[#059669]" />
                Sudah Visite
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-[2px] bg-[#FEF3C7] border border-[#D97706]" />
                Belum Visite
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-full bg-[#E11D48]" />
                Alergi / Alert
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-[2px] bg-white border border-[#CFC9BE]" />
                Kosong
              </span>
            </div>
          </div>

          {/* Floating Bottom-Right: Hover Patient Quick Tooltip */}
          {hoveredBed?.bed.current_patient && !editMode && (
            <div className="pointer-events-none absolute right-3 bottom-3 z-20 w-[300px] rounded-[6px] border border-[var(--line-strong)] bg-[var(--canvas)] shadow-[0_10px_28px_rgba(24,23,21,0.14)] p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[12.5px] font-bold text-[var(--ink)] truncate">
                    {hoveredBed.bed.current_patient.name}
                  </div>
                  <div className="text-[11px] text-[var(--ink-3)] font-mono">
                    RM {hoveredBed.bed.current_patient.medical_record_number} · {hoveredBed.roomLabel} · Bed {hoveredBed.bed.bed_number}
                  </div>
                </div>
                {hoveredBed.bed.current_patient.visited_today ? (
                  <span className="shrink-0 rounded-[4px] bg-[var(--wa-tint)] border border-[var(--wa)]/30 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--wa)]">
                    Visite ✓
                  </span>
                ) : (
                  <span className="shrink-0 rounded-[4px] bg-amber-50 border border-amber-300 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    Belum
                  </span>
                )}
              </div>

              <div className="mt-2 pt-2 border-t border-[var(--line)] space-y-1 text-[11.5px] text-[var(--ink-2)]">
                {hoveredBed.bed.current_patient.doctor_name && (
                  <div className="flex items-center gap-1.5 truncate">
                    <Stethoscope className="h-3 w-3 text-[var(--ink-3)] shrink-0" />
                    <span className="truncate">{hoveredBed.bed.current_patient.doctor_name}</span>
                  </div>
                )}
                {hoveredBed.bed.current_patient.diagnosis && (
                  <div className="truncate text-[var(--ink)]">
                    Dx: {hoveredBed.bed.current_patient.diagnosis}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[var(--ink-3)] pt-0.5">
                  <span>Hari ke-{hoveredBed.bed.current_patient.days_of_stay}</span>
                  {hoveredBed.bed.current_patient.latest_bp && (
                    <span>TD {hoveredBed.bed.current_patient.latest_bp}</span>
                  )}
                  {hoveredBed.bed.current_patient.latest_hr ? (
                    <span>N {hoveredBed.bed.current_patient.latest_hr}</span>
                  ) : null}
                  {hoveredBed.bed.current_patient.latest_spo2 ? (
                    <span>SpO2 {hoveredBed.bed.current_patient.latest_spo2}%</span>
                  ) : null}
                </div>
              </div>
            </div>
          )}

          {/* Floating Bottom-Center: Selected Multi-Bed Room Bar */}
          {selectedSlotData && (selectedSlotData.mapping?.room_id || selectedSlotData.mapping?.room_unit_id) && !editMode && !hoveredBed && (
            <div className="absolute left-1/2 -translate-x-1/2 bottom-12 sm:bottom-3 z-20 w-[min(680px,calc(100vw-24px))] rounded-[8px] border border-[var(--line-strong)] bg-[var(--canvas)]/98 backdrop-blur-xs shadow-[0_14px_34px_rgba(24,23,21,0.16)] overflow-hidden">
              <div className="bg-[var(--subtle)] border-b border-[var(--line)] px-3.5 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px] min-w-0">
                  <BedDouble className="h-3.5 w-3.5 text-[var(--wa)] shrink-0" />
                  <span className="font-bold text-[var(--ink)] truncate">
                    {selectedSlotData.displayName}
                  </span>
                  <span className="font-mono text-[11px] text-[var(--ink-3)] shrink-0">
                    {selectedSlotData.occupiedCount}/{selectedSlotData.beds.length} terisi
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {canEditLayout && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem(selectedSlotData.slot);
                        setMappingDialogOpen(true);
                      }}
                      className="text-[11px] text-[var(--ink-2)] hover:text-[var(--ink)] underline-offset-2 hover:underline"
                    >
                      Ubah Pemetaan
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedItemId(null)}
                    className="text-[var(--ink-3)] hover:text-[var(--ink)]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="p-2.5 flex flex-wrap gap-2 max-h-[150px] overflow-y-auto">
                {selectedSlotData.beds.map((bed) => {
                  const pat = bed.current_patient;
                  return (
                    <button
                      key={bed.id}
                      type="button"
                      disabled={!pat}
                      onClick={() => pat && openPatientDrawer(pat)}
                      className={cn(
                        "flex-1 min-w-[155px] text-left rounded-[5px] border px-2.5 py-1.5 transition-colors",
                        pat
                          ? pat.visited_today
                            ? "border-[var(--wa)]/40 bg-[var(--canvas)] hover:border-[var(--wa)]"
                            : "border-amber-300 bg-[var(--canvas)] hover:border-amber-500"
                          : "border-[var(--line)] bg-[var(--subtle)]/70 opacity-70 cursor-default"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono text-[11px] font-bold text-[var(--ink)]">
                          Bed {bed.bed_number}
                        </span>
                        {pat ? (
                          pat.visited_today ? (
                            <CheckCircle2 className="h-3 w-3 text-[var(--wa)]" />
                          ) : (
                            <Clock className="h-3 w-3 text-amber-700" />
                          )
                        ) : (
                          <span className="text-[10px] text-[var(--ink-3)]">Kosong</span>
                        )}
                      </div>
                      {pat ? (
                        <div className="mt-0.5 text-[11.5px] font-semibold text-[var(--ink)] truncate">
                          {pat.name}
                        </div>
                      ) : (
                        <div className="mt-0.5 text-[10.5px] text-[var(--ink-3)]">Tersedia</div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Fullscreen Grid Kamar View */
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-3">
          {filteredGridRooms.length === 0 ? (
            <div className="border border-[var(--line)] rounded-[8px] bg-[var(--canvas)] py-16 text-center text-[13px] text-[var(--ink-3)]">
              Tidak ada pasien rawat inap yang sesuai filter.
            </div>
          ) : (
            filteredGridRooms.map((room) => (
              <div
                key={room.id}
                className="border border-[var(--line)] rounded-[8px] bg-[var(--canvas)] overflow-hidden"
              >
                <div className="bg-[var(--subtle)] border-b border-[var(--line)] px-4 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-bold text-[var(--ink)]">{room.name}</span>
                    <span className="font-mono text-[11px] text-[var(--ink-3)]">{room.code}</span>
                  </div>
                  <span className="text-[11.5px] font-mono text-[var(--ink-2)]">
                    {room.units.reduce(
                      (sum, u) => sum + u.beds.filter((b) => b.current_patient).length,
                      0
                    )}
                    /{room.units.reduce((sum, u) => sum + u.beds.length, 0)} terisi
                  </span>
                </div>

                <div className="divide-y divide-[var(--line)]">
                  {room.units.map((unit) => (
                    <div key={unit.id} className="px-4 py-3">
                      <div className="text-[11.5px] font-semibold uppercase tracking-[0.04em] text-[var(--ink-3)] mb-2">
                        {unit.name}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                        {unit.beds.map((bed) => {
                          const pat = bed.current_patient;
                          return (
                            <button
                              key={bed.id}
                              type="button"
                              disabled={!pat}
                              onClick={() => pat && openPatientDrawer(pat)}
                              className={cn(
                                "text-left rounded-[6px] border px-3 py-2.5 transition-colors",
                                pat
                                  ? pat.visited_today
                                    ? "border-[var(--wa)]/40 bg-[var(--canvas)] hover:border-[var(--wa)]"
                                    : "border-amber-300 bg-[var(--canvas)] hover:border-amber-500"
                                  : "border-[var(--line)] bg-[var(--subtle)]/60 opacity-75 cursor-default"
                              )}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11.5px] font-bold text-[var(--ink)]">
                                  Bed {bed.bed_number}
                                </span>
                                {pat ? (
                                  <div className="flex items-center gap-1.5">
                                    {(pat.allergy_count > 0 || pat.has_vital_alert) && (
                                      <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                                    )}
                                    {pat.visited_today ? (
                                      <span className="inline-flex items-center gap-0.5 rounded-[4px] bg-[var(--wa-tint)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--wa)]">
                                        <CheckCircle2 className="h-2.5 w-2.5" />
                                        Visite
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-0.5 rounded-[4px] bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                        <Clock className="h-2.5 w-2.5" />
                                        Belum
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-[10.5px] text-[var(--ink-3)]">Kosong</span>
                                )}
                              </div>

                              {pat ? (
                                <div className="mt-1.5 space-y-0.5">
                                  <div className="text-[12.5px] font-semibold text-[var(--ink)] truncate">
                                    {pat.name}
                                  </div>
                                  <div className="text-[11px] font-mono text-[var(--ink-3)] truncate">
                                    RM {pat.medical_record_number} · Hari ke-{pat.days_of_stay}
                                  </div>
                                  <div className="text-[11px] text-[var(--ink-2)] truncate">
                                    {pat.doctor_name || "DPJP belum ditentukan"}
                                  </div>
                                  {pat.diagnosis && (
                                    <div className="text-[11px] text-[var(--ink-3)] truncate">
                                      {pat.diagnosis}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="mt-1.5 text-[11px] text-[var(--ink-3)]">
                                  Tempat tidur tersedia
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Visite Right-Side Drawer */}
      <VisiteDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        patient={activePatient}
        currentIndex={activePatientIndex}
        totalCount={navigablePatients.length}
        onPrev={handleDrawerPrev}
        onNext={handleDrawerNext}
        onVisiteUpdated={() => fetchBoard(true)}
      />

      {/* Slot Mapping, Area & SVG Edit Dialog */}
      <SlotMappingDialog
        open={mappingDialogOpen}
        onOpenChange={setMappingDialogOpen}
        item={editingItem}
        currentMapping={editingItem ? slotMappings[editingItem.id] : undefined}
        allMappings={slotMappings}
        rooms={rooms}
        canEditLayout={canEditLayout}
        saving={savingMapping}
        onSave={handleSaveSlotDialog}
        onDeleteBox={handleDeleteBox}
      />

      {/* Add Custom SVG Dialog */}
      <AddSvgDialog
        open={addSvgOpen}
        onOpenChange={setAddSvgOpen}
        onAdd={handleAddSvgItem}
      />

      {/* Add / Edit Floor Dialog */}
      <FloorDialog
        open={floorDialogOpen}
        onOpenChange={setFloorDialogOpen}
        mode={floorDialogMode}
        floor={floorDialogTarget}
        canDelete={effectiveFloors.length > 1}
        saving={savingMapping}
        onSubmit={handleSubmitFloorDialog}
        onDelete={handleDeleteFloor}
      />
    </div>
  );
}
