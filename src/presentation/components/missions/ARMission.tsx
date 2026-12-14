import { GameIcon } from "@/presentation/components/icons/GameIcon";
import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { ARCompanion } from "@/presentation/components/missions/ARCompanion";
import { ZONE_ACCENT, type ZoneKey } from "@/domain/world/dioramas";
import { zoneInfo } from "@/domain/world/world";
import { withAlpha } from "@/domain/identity/archetype";

interface Props {
  title: string;
  children: (helpers: { stream: MediaStream | null }) => React.ReactNode;
  onClose: () => void;
  zone?: ZoneKey | null; // zona del Mundo en la que se ambienta la misión
}

const NO_CAMERA = "Sin cámara: tu héroe te acompaña en su mundo.";

/** Host: pide cámara, muestra stream a pantalla completa con overlay AR */
export function ARMissionHost({ title, children, onClose, zone = null }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  // La misión solo se abre en el navegador: sin cámara se sabe desde el primer render.
  const cameraSupported = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
  const [error, setError] = useState<string | null>(cameraSupported ? null : NO_CAMERA);
  const [requesting, setRequesting] = useState(cameraSupported);

  // 1) Pedir cámara una sola vez
  useEffect(() => {
    let active = true;
    let acquired: MediaStream | null = null;

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return;

    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (!active) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        acquired = s;
        setStream(s);
      } catch (e) {
        // El navegador da mensajes técnicos en inglés ("Requested device not found"): se usa el tipo de error.
        const denied = e instanceof Error && e.name === "NotAllowedError";
        setError(denied ? "Sin permiso de cámara: tu héroe te acompaña en su mundo. Actívalo en tu navegador para verlo en el tuyo." : NO_CAMERA);
      } finally {
        if (active) setRequesting(false);
      }
    })();

    return () => {
      active = false;
      acquired?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  // 2) Cuando ya tenemos stream Y el <video> está montado, conectamos srcObject.
  //    Esto evita la race condition: el <video> sólo se renderiza si stream existe,
  //    así que el ref no estaba listo dentro del async getUserMedia.
  useEffect(() => {
    if (stream && videoRef.current) {
      videoRef.current.srcObject = stream;
      videoRef.current.play().catch(() => {});
    }
  }, [stream]);

  return (
    <div className="fixed inset-0 z-[58] flex flex-col bg-black">
      {stream ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        // Sin cámara la misión sigue: el héroe aparece sobre su mundo (como en Sendero consciente).
        <div className="absolute inset-0 bg-gradient-to-br from-primary/20 to-soul-teal/20" />
      )}
      {!stream && (
        <p role="status" className="absolute inset-x-0 top-24 z-20 mx-auto w-fit max-w-[90%] rounded-full bg-card/90 px-3 py-1.5 text-center text-xs text-muted-foreground backdrop-blur-sm">
          {requesting ? "Buscando tu cámara…" : error ?? NO_CAMERA}
        </p>
      )}

      {/* Ambientación de la zona: degradado de su color sobre la cámara */}
      {zone && <ZoneTint zone={zone} />}

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent px-4 py-3">
        <div>
          <p className="text-xs uppercase tracking-wider text-white/70">Misión AR</p>
          <h2 className="font-cinzel text-base font-semibold text-white drop-shadow">{title}</h2>
          {zone && <ZoneChip zone={zone} />}
        </div>
        <button
          onClick={onClose}
          aria-label="Cerrar misión"
          className="flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur transition hover:bg-black/60"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="relative z-10 flex flex-1 flex-col">{children({ stream })}</div>
    </div>
  );
}

// Personaje 3D del arquetipo sobre la cámara; ver ARCompanion para la interacción.
interface AvatarOverlayProps {
  zone?: ZoneKey | null;
  scale?: number;
  onTap?: () => void;
  tapLabel?: string;
  celebrate?: boolean;
}
export function AvatarOverlay({ scale = 1, onTap, tapLabel, celebrate, zone }: AvatarOverlayProps) {
  return <ARCompanion scale={scale} onTap={onTap} tapLabel={tapLabel} celebrate={celebrate} zone={zone} />;
}

// Etiqueta con la zona del Mundo de la misión.
export function ZoneChip({ zone }: { zone: ZoneKey }) {
  const info = zoneInfo(zone);
  return (
    <span className="mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold text-white backdrop-blur" style={{ backgroundColor: withAlpha(ZONE_ACCENT[zone], 0.55) }}>
      <GameIcon name={info.icon} className="h-3.5 w-3.5" /> {info.name}
    </span>
  );
}

// Degradado del color de la zona en los bordes de la cámara.
export function ZoneTint({ zone }: { zone: ZoneKey }) {
  const accent = ZONE_ACCENT[zone];
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0"
      style={{ background: `linear-gradient(to bottom, ${withAlpha(accent, 0.35)}, transparent 30%, transparent 60%, ${withAlpha(accent, 0.45)})` }}
    />
  );
}
