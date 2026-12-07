/**
 * The top of a booked worker's shift page on the day of the shift.
 *
 *   Map: the venue, the 1-mile clock-in zone drawn around it, and the
 *   worker's live position when the device shares it.
 *   Panel: on the clock → the running time (less breaks) and when they
 *   clocked in; before that → whether they can clock in yet and how far
 *   they are from the zone. "Show details" opens the breakdown.
 */
import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronDown, Coffee } from 'lucide-react';
import { AppMap } from '@/components/AppMap';
import { formatTime, haversineMiles } from '@/lib/supabase';
import { rememberFix, type TimeEntryRow } from '@/hooks/useTimeEntry';

/** Clock-in geofence, same as the server's GEOFENCE_MILES. */
export const GEOFENCE_MILES = 1;
const GEOFENCE_METERS = GEOFENCE_MILES * 1609.344;

function useLivePosition(enabled: boolean) {
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => {
    if (!enabled || typeof navigator === 'undefined' || !navigator.geolocation) return;
    let id: number | null = null;
    // Only follow the device when the worker already allowed location (clock-in
    // asks); never pop a permission prompt just for the map.
    const start = () => {
      id = navigator.geolocation.watchPosition(
        (p) => { rememberFix(p.coords.latitude, p.coords.longitude); setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); },
        () => { /* denied or unavailable: the zone still shows */ },
        { enableHighAccuracy: true, maximumAge: 15_000, timeout: 20_000 },
      );
    };
    const perms = (navigator as Navigator & { permissions?: Permissions }).permissions;
    if (perms?.query) {
      perms.query({ name: 'geolocation' as PermissionName })
        .then((s) => { if (s.state === 'granted') start(); })
        .catch(() => { /* unknown: skip */ });
    }
    return () => { if (id != null) navigator.geolocation.clearWatch(id); };
  }, [enabled]);
  return pos;
}

function useTick(ms: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

const pad = (n: number) => String(n).padStart(2, '0');
const clockFace = (secs: number) => `${pad(Math.floor(secs / 3600))}:${pad(Math.floor((secs % 3600) / 60))}:${pad(secs % 60)}`;

function untilText(ms: number): string {
  const mins = Math.max(1, Math.ceil(ms / 60_000));
  const h = Math.floor(mins / 60);
  return h ? `${h}h ${pad(mins % 60)}m` : `${mins} min`;
}

export function InShiftHero({
  venue, title, timezone, startISO, endISO, payRate, payPeriod, entry, clockOpensMs, onBack,
}: {
  venue: { lat: number; lng: number };
  title: string;
  timezone: string | null;
  startISO: string | null;
  endISO: string | null;
  payRate: number;
  payPeriod: string | null;
  /** The worker's open time entry, or null before clocking in. */
  entry: TimeEntryRow | null;
  clockOpensMs: number;
  onBack: () => void;
}) {
  const onClock = !!entry && !entry.clock_out;
  const onBreak = onClock && !!entry!.break_started_at;
  const now = useTick(1000);
  const me = useLivePosition(true);
  const [details, setDetails] = useState(false);

  const breakMs = onClock ? entry!.breakMinutes * 60_000 + (onBreak ? now - Date.parse(entry!.break_started_at!) : 0) : 0;
  const workedSecs = onClock ? Math.max(0, Math.floor((now - Date.parse(entry!.clock_in) - breakMs) / 1000)) : 0;
  const hourly = !payPeriod || /^(hr|hour|hourly|h)$/i.test(payPeriod);
  const earned = hourly && payRate > 0 ? (workedSecs / 3600) * payRate : null;
  const miles = me ? haversineMiles(me.lat, me.lng, venue.lat, venue.lng) : null;
  const inZone = miles != null && miles <= GEOFENCE_MILES;
  const opensIn = Number.isFinite(clockOpensMs) ? clockOpensMs - now : 0;

  const markers = [
    { id: 'venue', lat: venue.lat, lng: venue.lng },
    ...(me ? [{ id: 'me', lat: me.lat, lng: me.lng, kind: 'me' as const }] : []),
  ];

  return (
    <div className="relative" data-testid="in-shift-hero">
      {/* Map with the clock-in zone */}
      <div className="relative h-[calc(env(safe-area-inset-top)+240px)] bg-[#E5E7EB]">
        <AppMap center={venue} zoom={13} interactive={false} markers={markers}
          circle={{ lat: venue.lat, lng: venue.lng, radiusMeters: GEOFENCE_METERS }}
          ariaLabel={`Map of ${title} with the 1-mile clock-in zone`} />
        <button type="button" aria-label="Go back" onClick={onBack} data-testid="btn-in-shift-back"
          className="absolute z-[2] top-[calc(env(safe-area-inset-top)+12px)] left-4 w-11 h-11 rounded-full bg-white shadow-md flex items-center justify-center">
          <ChevronLeft size={22} aria-hidden className="text-[#0A1628]" />
        </button>
      </div>

      {/* Status panel */}
      <div className="relative -mt-5 z-[3] rounded-t-[22px] bg-[#0A1628] px-5 pt-5 pb-9 text-white">
        {onClock ? (
          <>
            <p className={`text-[16px] font-semibold flex items-center gap-2 ${onBreak ? 'text-amber-300' : 'text-white'}`}>
              {onBreak ? <><Coffee size={16} aria-hidden /> On break</> : 'Clocked in'}
            </p>
            <p className="text-[44px] leading-[1.1] font-bold tabular-nums tracking-tight mt-1" data-testid="in-shift-timer" aria-live="off">
              {clockFace(workedSecs)}
            </p>
            <p className="text-white/75 text-[15px] mt-1">
              Clocked in at <b className="text-white font-semibold">{formatTime(entry!.clock_in, timezone)}</b>
              {onBreak && <> · timer paused</>}
            </p>
          </>
        ) : opensIn > 0 ? (
          <>
            <p className="text-white/80 text-[15px] font-semibold">Clock in opens in</p>
            <p className="text-[40px] leading-[1.1] font-bold tabular-nums mt-1">{untilText(opensIn)}</p>
            <p className="text-white/75 text-[15px] mt-1">
              At {formatTime(new Date(clockOpensMs).toISOString(), timezone)}, 10 minutes before call time
            </p>
          </>
        ) : (
          <>
            <p className="text-white/80 text-[15px] font-semibold">Ready to clock in</p>
            <p className="text-[30px] leading-[1.15] font-bold mt-1">
              {miles == null ? 'Head to the venue' : inZone ? "You're in the zone" : `${miles < 10 ? miles.toFixed(1) : Math.round(miles)} mi away`}
            </p>
            <p className="text-white/75 text-[15px] mt-1">
              {miles != null && !inZone ? `Get within ${GEOFENCE_MILES} mile (the blue circle) to clock in.` : 'Tap Clock in below when you arrive.'}
            </p>
          </>
        )}

        {details && (
          <div className="mt-4 rounded-[14px] bg-white/[0.07] border border-white/10 px-4 py-1" data-testid="in-shift-details">
            {startISO && (
              <Row label="Scheduled" value={`${formatTime(startISO, timezone)}${endISO ? ` – ${formatTime(endISO, timezone)}` : ''}`} />
            )}
            {onClock && <Row label="Break taken" value={`${Math.round(breakMs / 60_000)} min`} />}
            {onClock && earned != null && <Row label="Earned so far" value={`$${earned.toFixed(2)}`} />}
            {!onClock && payRate > 0 && <Row label="Pay" value={hourly ? `$${payRate}/hr` : `$${payRate} flat`} />}
            <Row label="Clock-in zone" value={miles == null ? `Within ${GEOFENCE_MILES} mile of the venue` : inZone ? `Inside · ${miles.toFixed(1)} mi from venue` : `Outside · ${miles.toFixed(1)} mi away`} />
          </div>
        )}

        <button type="button" onClick={() => setDetails((d) => !d)} aria-expanded={details} data-testid="btn-in-shift-details"
          className="absolute left-1/2 -translate-x-1/2 -bottom-5 h-10 px-5 rounded-full bg-white border border-[#E5E7EB] shadow-sm text-[#111827] text-[15px] font-semibold flex items-center gap-1.5">
          {details ? 'Hide details' : 'Show details'}
          <ChevronDown size={16} aria-hidden className={`transition-transform ${details ? 'rotate-180' : ''}`} />
        </button>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 border-b border-white/10 last:border-0">
      <span className="text-white/70 text-[14px]">{label}</span>
      <span className="text-white text-[14px] font-semibold text-right">{value}</span>
    </div>
  );
}
