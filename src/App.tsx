import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Menu,
  MinusCircle,
  Phone,
  RotateCcw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';

type DepartmentId = 'club' | 'restaurant' | 'bowling';
type TimeRange = [openMinutes: number, closeMinutes: number];

type ContactTopic =
  | 'Membership enquiry'
  | 'Restaurant booking'
  | 'Bowling / arcade booking'
  | 'Function or venue hire'
  | 'General enquiry';

interface DepartmentConfig {
  id: DepartmentId;
  index: string;
  name: string;
  shortName: string;
  subtitle: string;
  primaryExt: string;
  lateClosing?: boolean;
  contacts: Array<{ label: string; value: string; sublabel?: string; type: 'phone' | 'email'; href?: string }>;
  scheduleRows: Array<{ days: string; hours: string; dayIndices: number[]; isClosed?: boolean }>;
  footnote: string;
  weeklyHours: Record<number, TimeRange | null>;
  secondaryAction: { label: string; href?: string; topic?: ContactTopic };
}

interface HolidayEntry {
  id: string;
  date: string;
  endDate?: string;
  name: string;
  closedAll: boolean;
  note: string;
  hours?: Partial<Record<DepartmentId, TimeRange | null>>;
}

interface StaffOverrides {
  notice: string;
  closures: Array<{ date: string; reason?: string }>;
  closedEarlyDate: string | null;
  closedEarlyDepts: DepartmentId[];
}

interface NZDateTime {
  dateStr: string;
  year: number;
  day: number;
  minutes: number;
  dayLabel: string;
  timeLabel: string;
  tzLabel: string;
}

interface DepartmentStatus {
  kind: 'open' | 'soon' | 'closed';
  label: string;
  detail: string;
  contextNote?: string;
}

const TIMEZONE = 'Pacific/Auckland';
const CLOSING_SOON_MINUTES = 45;
const STAFF_STORAGE_KEY = 'pkc-staff-overrides-v2';

const CLUB_INFO = {
  name: 'Pukekohe Cosmopolitan Club',
  shortName: 'Pukekohe Cossie',
  streetAddress: '78 Nelson Street',
  suburb: 'Pukekohe',
  cityPostcode: 'Auckland 2120',
  fullAddress: '78 Nelson Street, Pukekohe, Auckland 2120, New Zealand',
  phoneDisplay: '09 238 8404',
  phoneHref: 'tel:+6492388404',
  email: 'office@pukecossie.org.nz',
  websiteUrl: 'https://pukecossie.org.nz/',
  facebookUrl: 'https://www.facebook.com/PukekoheCosmopolitanClub/',
  mapsDirectionsUrl:
    'https://www.google.com/maps/search/?api=1&query=Pukekohe+Cosmopolitan+Club+78+Nelson+Street+Pukekohe+Auckland+2120',
  mapsEmbedUrl:
    'https://www.google.com/maps?q=78%20Nelson%20Street%2C%20Pukekohe%2C%20Auckland%202120%2C%20New%20Zealand&output=embed',
  coordinates: '37.2030° S, 174.9016° E',
};

const DEFAULT_NOTICE =
  'Welcome to Pukekohe Cossie — check our seasonal holiday hours before visiting, and please phone ahead to confirm lane availability.';

const CONTACT_TOPICS: ContactTopic[] = [
  'Membership enquiry',
  'Restaurant booking',
  'Bowling / arcade booking',
  'Function or venue hire',
  'General enquiry',
];

const HOLIDAY_ENTRIES: HolidayEntry[] = [
  {
    id: 'christmas-2026',
    date: '2026-12-25',
    name: 'Christmas Day',
    closedAll: true,
    note: 'All departments closed. Wishing our members and guests a Merry Christmas.',
  },
  {
    id: 'boxing-day-2026',
    date: '2026-12-26',
    name: 'Boxing Day',
    closedAll: false,
    note: 'Main Club & Indweller open normal hours · MegaStrike closed.',
    hours: { bowling: null },
  },
  {
    id: 'new-years-day-2027',
    date: '2027-01-01',
    name: "New Year's Day",
    closedAll: false,
    note: 'Main Club open from 11:30 am · MegaStrike & Indweller closed.',
    hours: { bowling: null, restaurant: null },
  },
  {
    id: 'day-after-ny-2027',
    date: '2027-01-02',
    name: "Day after New Year's Day",
    closedAll: false,
    note: 'Main Club open from 11:30 am · MegaStrike & Indweller closed.',
    hours: { bowling: null, restaurant: null },
  },
  {
    id: 'indweller-summer-2027',
    date: '2027-01-01',
    endDate: '2027-01-16',
    name: 'Indweller Summer Break',
    closedAll: false,
    note: 'Indweller Restaurant closed for its summer break (reopens Sunday 17 Jan at 12:00 pm). Main Club remains open.',
    hours: { restaurant: null },
  },
];

const DEPARTMENTS: DepartmentConfig[] = [
  {
    id: 'club',
    index: '01',
    name: 'Main Club',
    shortName: 'Main Club',
    subtitle: 'Office, main bar, cue sports, darts, gaming, and courtesy van desk.',
    primaryExt: 'ext 1 / 3',
    lateClosing: true,
    contacts: [
      { label: 'Club office', value: '09 238 8404', sublabel: 'ext 1', type: 'phone', href: 'tel:+6492388404,1' },
      { label: 'Main bar', value: '09 238 8404', sublabel: 'ext 3', type: 'phone', href: 'tel:+6492388404,3' },
      { label: 'Email', value: 'office@pukecossie.org.nz', type: 'email' },
    ],
    scheduleRows: [{ days: 'Mon – Sun', hours: '11:30 am – late', dayIndices: [0, 1, 2, 3, 4, 5, 6] }],
    footnote: 'Closing times vary depending on daily patronage. Enter via the main Nelson Street doors.',
    weeklyHours: {
      0: [690, 1410], 1: [690, 1410], 2: [690, 1410], 3: [690, 1410],
      4: [690, 1410], 5: [690, 1410], 6: [690, 1410],
    },
    secondaryAction: { label: 'Courtesy van details', href: '#courtesy-van' },
  },
  {
    id: 'restaurant',
    index: '02',
    name: 'Indweller Restaurant',
    shortName: 'Indweller',
    subtitle: 'Club dining and group tables. Entrance at the rear of the main building.',
    primaryExt: 'ext 4',
    contacts: [
      { label: 'Bookings & enquiries', value: '09 238 8404', sublabel: 'ext 4', type: 'phone', href: 'tel:+6492388404,4' },
    ],
    scheduleRows: [
      { days: 'Mon – Tue', hours: 'Closed', dayIndices: [1, 2], isClosed: true },
      { days: 'Wed – Sun', hours: '12:00 pm – 8:00 pm', dayIndices: [0, 3, 4, 5, 6] },
    ],
    footnote: 'Closing times may vary based on patronage. Phone ext 4 for same-day table availability.',
    weeklyHours: {
      0: [720, 1200], 1: null, 2: null, 3: [720, 1200],
      4: [720, 1200], 5: [720, 1200], 6: [720, 1200],
    },
    secondaryAction: { label: 'Send a table enquiry', topic: 'Restaurant booking' },
  },
  {
    id: 'bowling',
    index: '03',
    name: 'MegaStrike Bowling & Arcade',
    shortName: 'MegaStrike',
    subtitle: 'Tenpin lanes, arcade games, and group bookings inside the bowls complex.',
    primaryExt: 'ext 2',
    contacts: [
      { label: 'Lane bookings', value: '09 238 8404', sublabel: 'ext 2', type: 'phone', href: 'tel:+6492388404,2' },
    ],
    scheduleRows: [
      { days: 'Mon – Tue', hours: '11:00 am – 8:00 pm', dayIndices: [1, 2] },
      { days: 'Wed – Sat', hours: '10:00 am – 10:00 pm', dayIndices: [3, 4, 5, 6] },
      { days: 'Sunday', hours: '10:00 am – 8:00 pm', dayIndices: [0] },
    ],
    footnote: 'Bowling lanes are reserved for club league play after 6:00 pm on Mondays and Wednesdays.',
    weeklyHours: {
      0: [600, 1200], 1: [660, 1200], 2: [660, 1200], 3: [600, 1320],
      4: [600, 1320], 5: [600, 1320], 6: [600, 1320],
    },
    secondaryAction: { label: 'Send a lane enquiry', topic: 'Bowling / arcade booking' },
  },
];

const EMPTY_OVERRIDES: StaffOverrides = {
  notice: '',
  closures: [],
  closedEarlyDate: null,
  closedEarlyDepts: [],
};

const DAY_LOOKUP: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const partsFmt = new Intl.DateTimeFormat('en-NZ', {
  timeZone: TIMEZONE, hourCycle: 'h23', year: 'numeric', month: '2-digit',
  day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  weekday: 'short', timeZoneName: 'short',
});
const dayFmt = new Intl.DateTimeFormat('en-NZ', { timeZone: TIMEZONE, weekday: 'short', day: 'numeric', month: 'short' });
const utcPrettyFmt = new Intl.DateTimeFormat('en-NZ', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
const utcShortFmt = new Intl.DateTimeFormat('en-NZ', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });

function getNZNow(previewDateTime: string | null): NZDateTime {
  if (previewDateTime && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(previewDateTime)) {
    const [dateStr, timePart] = previewDateTime.split('T');
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hour, minute] = timePart.split(':').map(Number);
    const utcDate = new Date(Date.UTC(y, m - 1, d));
    return {
      dateStr,
      year: y,
      day: utcDate.getUTCDay(),
      minutes: hour * 60 + minute,
      dayLabel: utcPrettyFmt.format(utcDate),
      timeLabel: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`,
      tzLabel: 'NZ',
    };
  }
  const now = new Date();
  const map: Record<string, string> = {};
  for (const part of partsFmt.formatToParts(now)) {
    map[part.type] = part.value;
  }
  const hour = parseInt(map.hour ?? '0', 10) % 24;
  const minute = parseInt(map.minute ?? '0', 10);
  const second = parseInt(map.second ?? '0', 10);
  return {
    dateStr: `${map.year}-${map.month}-${map.day}`,
    year: parseInt(map.year ?? String(now.getUTCFullYear()), 10),
    day: DAY_LOOKUP[map.weekday ?? ''] ?? now.getDay(),
    minutes: hour * 60 + minute,
    dayLabel: dayFmt.format(now),
    timeLabel: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}`,
    tzLabel: map.timeZoneName ?? 'NZ',
  };
}

function addDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function prettyDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return utcPrettyFmt.format(new Date(Date.UTC(y, m - 1, d)));
}

function formatRange(startStr: string, endStr?: string): string {
  if (!endStr || endStr === startStr) return prettyDate(startStr);
  const [y1, m1, d1] = startStr.split('-').map(Number);
  const [y2, m2, d2] = endStr.split('-').map(Number);
  const startLabel = new Intl.DateTimeFormat('en-NZ', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(
    new Date(Date.UTC(y1, m1 - 1, d1)),
  );
  return `${startLabel} – ${utcShortFmt.format(new Date(Date.UTC(y2, m2 - 1, d2)))}`;
}

function formatMinutes(total: number): string {
  const h24 = Math.floor(total / 60) % 24;
  const mins = total % 60;
  const suffix = h24 >= 12 ? 'pm' : 'am';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

function loadOverrides(): StaffOverrides {
  try {
    const raw = window.localStorage.getItem(STAFF_STORAGE_KEY);
    if (!raw) return { ...EMPTY_OVERRIDES };
    const parsed = JSON.parse(raw) as Partial<StaffOverrides>;
    const valid: DepartmentId[] = ['club', 'restaurant', 'bowling'];
    return {
      notice: typeof parsed.notice === 'string' ? parsed.notice : '',
      closures: Array.isArray(parsed.closures)
        ? parsed.closures.filter((c) => c && typeof c.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.date))
        : [],
      closedEarlyDate: typeof parsed.closedEarlyDate === 'string' ? parsed.closedEarlyDate : null,
      closedEarlyDepts: Array.isArray(parsed.closedEarlyDepts)
        ? parsed.closedEarlyDepts.filter((id): id is DepartmentId => valid.includes(id as DepartmentId))
        : [],
    };
  } catch {
    return { ...EMPTY_OVERRIDES };
  }
}

function saveOverrides(next: StaffOverrides): boolean {
  try {
    window.localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

function holidaysFor(dateStr: string): HolidayEntry[] {
  return HOLIDAY_ENTRIES.filter((entry) => dateStr >= entry.date && dateStr <= (entry.endDate ?? entry.date));
}

function resolveHours(dept: DepartmentConfig, dateStr: string, day: number, overrides: StaffOverrides, todayStr: string) {
  const local = overrides.closures.find((c) => c.date === dateStr);
  if (local) return { hours: null, reason: local.reason || 'Local closure override' };
  if (dateStr === todayStr && overrides.closedEarlyDate === todayStr && overrides.closedEarlyDepts.includes(dept.id)) {
    return { hours: null, reason: 'Marked closed for today' };
  }
  const matching = holidaysFor(dateStr);
  if (matching.length > 0) {
    const allClosed = matching.find((e) => e.closedAll);
    if (allClosed) return { hours: null, reason: allClosed.name };
    let resolved: TimeRange | null | undefined;
    let reason: string | undefined;
    for (const entry of matching) {
      if (entry.hours && Object.prototype.hasOwnProperty.call(entry.hours, dept.id)) {
        const val = entry.hours[dept.id];
        if (val === null) {
          resolved = null;
          reason = entry.name;
        } else if (resolved !== null && val) {
          resolved = val;
          reason = entry.name;
        }
      }
    }
    if (resolved !== undefined) return { hours: resolved, reason };
  }
  return { hours: dept.weeklyHours[day] ?? null };
}

function computeStatus(dept: DepartmentConfig, now: NZDateTime, overrides: StaffOverrides): DepartmentStatus {
  const { hours, reason } = resolveHours(dept, now.dateStr, now.day, overrides, now.dateStr);
  const nextDetail = () => {
    for (let i = 1; i <= 30; i += 1) {
      const nextDate = addDays(now.dateStr, i);
      const r = resolveHours(dept, nextDate, (now.day + i) % 7, overrides, now.dateStr);
      if (r.hours) return `Opens ${i === 1 ? 'tomorrow' : prettyDate(nextDate)} at ${formatMinutes(r.hours[0])}`;
    }
    return 'Check holiday hours or call the club';
  };
  if (!hours) return { kind: 'closed', label: reason ? `Closed · ${reason}` : 'Closed today', detail: nextDetail() };
  const [openMin, closeMin] = hours;
  const closeText = dept.lateClosing ? `${formatMinutes(closeMin)} (late)` : formatMinutes(closeMin);
  let contextNote: string | undefined;
  if (reason) {
    contextNote = `${reason} hours apply today.`;
  } else if (dept.id === 'bowling' && (now.day === 1 || now.day === 3) && now.minutes < closeMin) {
    contextNote =
      now.minutes >= 1080
        ? 'League play is active — bowling lanes reserved (arcade remains open).'
        : 'League night — lanes reserved after 6:00 pm.';
  }
  if (now.minutes < openMin) {
    return { kind: 'closed', label: `Opens at ${formatMinutes(openMin)}`, detail: `Closed right now · open until ${closeText}`, contextNote };
  }
  if (now.minutes >= closeMin) return { kind: 'closed', label: 'Closed', detail: nextDetail() };
  if (closeMin - now.minutes <= CLOSING_SOON_MINUTES) {
    return { kind: 'soon', label: 'Closing soon', detail: `Open until ${closeText}`, contextNote };
  }
  return { kind: 'open', label: 'Open now', detail: `Until ${closeText}`, contextNote };
}

async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below.
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.className = 'sr-only';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export function App() {
  const [tick, setTick] = useState(0);
  const [previewDateTime, setPreviewDateTime] = useState<string | null>(null);
  const [overrides, setOverrides] = useState<StaffOverrides>(() => loadOverrides());
  const [noticeVisible, setNoticeVisible] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [holidayOpen, setHolidayOpen] = useState(false);
  const [showPast, setShowPast] = useState(false);
  const [staffOpen, setStaffOpen] = useState(false);
  const [noticeDraft, setNoticeDraft] = useState('');
  const [closureDate, setClosureDate] = useState('');
  const [closureReason, setClosureReason] = useState('');
  const [closureError, setClosureError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<ContactTopic>('Membership enquiry');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<{ name?: string; email?: string; message?: string }>({});
  const [prepared, setPrepared] = useState<{ href: string; text: string } | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedAddress, setCopiedAddress] = useState(false);
  const [copiedDraft, setCopiedDraft] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const toastTimer = useRef<number | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (previewDateTime) return;
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [previewDateTime]);

  useEffect(() => {
    if (!holidayOpen && !staffOpen && !mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setHolidayOpen(false);
        setStaffOpen(false);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [holidayOpen, staffOpen, mobileOpen]);

  useEffect(() => {
    document.body.style.overflow = holidayOpen || staffOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [holidayOpen, staffOpen]);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  const now = useMemo(() => {
    void tick;
    return getNZNow(previewDateTime);
  }, [previewDateTime, tick]);

  const statuses = useMemo<Record<string, DepartmentStatus>>(() => {
    const out: Record<string, DepartmentStatus> = {};
    for (const dept of DEPARTMENTS) out[dept.id] = computeStatus(dept, now, overrides);
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now.dateStr, now.day, now.minutes, overrides]);

  const activeNotice = overrides.notice.trim() ? overrides.notice.trim() : DEFAULT_NOTICE;
  const vanActive = [0, 4, 5, 6].includes(now.day);
  const activeEarly = overrides.closedEarlyDate === now.dateStr ? overrides.closedEarlyDepts : [];

  const headsUp = useMemo(() => {
    const tomorrow = addDays(now.dateStr, 1);
    const lc = overrides.closures.find((c) => c.date === tomorrow);
    if (lc) {
      return `Tomorrow (${prettyDate(tomorrow)}): ${lc.reason || 'Closed'} — all departments closed (local preview).`;
    }
    const starting = holidaysFor(tomorrow).filter((e) => !e.endDate || e.date === tomorrow);
    if (starting.length === 0) return null;
    const primary = starting.find((e) => !e.endDate) ?? starting[0];
    const fullClose = starting.some((e) => e.closedAll);
    return `Tomorrow (${prettyDate(tomorrow)}): ${primary.name} — ${fullClose ? 'the club is closed all day.' : primary.note}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now.dateStr, overrides]);

  const mergedHolidays = useMemo(() => {
    const cfg = HOLIDAY_ENTRIES.map((h) => ({
      id: h.id,
      sortDate: h.date,
      dateLabel: formatRange(h.date, h.endDate),
      name: h.name,
      note: h.note,
      statusLabel: h.closedAll ? 'Closed all day' : 'Special hours',
      statusKind: (h.closedAll ? 'closed' : 'special') as 'closed' | 'special' | 'local',
      isPast: (h.endDate ?? h.date) < now.dateStr,
    }));
    const local = overrides.closures.map((c) => ({
      id: `local-${c.date}`,
      sortDate: c.date,
      dateLabel: prettyDate(c.date),
      name: c.reason || 'Club closure',
      note: 'All departments closed — browser-local staff preview.',
      statusLabel: 'Local override',
      statusKind: 'local' as const,
      isPast: c.date < now.dateStr,
    }));
    return [...cfg, ...local].sort((a, b) => a.sortDate.localeCompare(b.sortDate));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now.dateStr, overrides.closures]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  const handleCopy = useCallback(async (text: string, msg: string) => {
    const ok = await copyText(text);
    showToast(ok ? msg : 'Could not copy automatically — please copy manually.');
  }, [showToast]);

  const openStaff = () => {
    setNoticeDraft(activeNotice);
    setConfirmReset(false);
    setClosureError('');
    setStaffOpen(true);
  };

  const updateOverrides = (next: StaffOverrides, msg?: string, showBar?: boolean) => {
    const saved = saveOverrides(next);
    setOverrides(next);
    if (showBar) setNoticeVisible(true);
    if (!saved) showToast('Updated for this session (storage unavailable).');
    else if (msg) showToast(msg);
  };

  const selectTopic = (topic: ContactTopic) => {
    setSelectedTopic(topic);
    setPrepared(null);
    setMobileOpen(false);
    document.getElementById('message')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => nameRef.current?.focus({ preventScroll: true }), 300);
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const n = name.trim();
    const p = phone.trim();
    const em = email.trim();
    const m = message.trim();
    const nextErr: { name?: string; email?: string; message?: string } = {};
    if (!n) nextErr.name = 'Please enter your name.';
    if (!em || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) nextErr.email = 'Please enter a valid email address.';
    if (!m) nextErr.message = 'Please enter a message.';
    setErrors(nextErr);
    if (Object.keys(nextErr).length > 0) {
      setPrepared(null);
      return;
    }
    const body = [`Name: ${n}`, `Email: ${em}`, p ? `Phone: ${p}` : null, `Topic: ${selectedTopic}`, '', m]
      .filter((line): line is string => line !== null)
      .join('\n');
    const subject = `[Website] ${selectedTopic} — ${n}`;
    const href = `mailto:${CLUB_INFO.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    const text = `To: ${CLUB_INFO.email}\nSubject: ${subject}\n\n${body}`;
    setPrepared({ href, text });
    window.location.href = href;
  };

  const jsonPreview = useMemo(
    () =>
      JSON.stringify(
        {
          notice: noticeDraft.trim() || DEFAULT_NOTICE,
          closures: overrides.closures,
          ...(activeEarly.length > 0 ? { closedEarlyToday: { date: now.dateStr, departments: activeEarly } } : {}),
        },
        null,
        2,
      ),
    [noticeDraft, overrides.closures, activeEarly, now.dateStr],
  );

  const upcomingHolidays = mergedHolidays.filter((h) => !h.isPast);
  const pastCount = mergedHolidays.length - upcomingHolidays.length;
  const visibleHolidays = showPast ? mergedHolidays : upcomingHolidays;

  const renderStatusIcon = (kind: DepartmentStatus['kind'], dark: boolean) => {
    if (kind === 'open') return <CheckCircle2 className={`w-4 h-4 shrink-0 ${dark ? 'text-emerald-400' : 'text-emerald-700'}`} aria-hidden="true" />;
    if (kind === 'soon') return <Clock className={`w-4 h-4 shrink-0 ${dark ? 'text-amber-300' : 'text-amber-800'}`} aria-hidden="true" />;
    return <MinusCircle className={`w-4 h-4 shrink-0 ${dark ? 'text-rose-300' : 'text-rose-700'}`} aria-hidden="true" />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:top-3 focus:left-3 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-slate-900 focus:text-white focus:text-sm focus:font-semibold">
        Skip to main content
      </a>

      <header className="sticky top-0 z-40 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-full flex items-center justify-between gap-8">
          <a href="#top" className="font-display text-base sm:text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 truncate">
            {CLUB_INFO.name}
          </a>
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7 text-sm text-slate-600">
            <a href="#departments" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">Departments</a>
            <a href="#location" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">Location</a>
            <a href="#courtesy-van" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">Courtesy Van</a>
            <button type="button" onClick={() => setHolidayOpen(true)} className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer">Holiday Hours</button>
            <a href="#message" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">Contact</a>
          </nav>
          <div className="flex items-center shrink-0">
            <button type="button" onClick={() => selectTopic('Membership enquiry')} className="hidden lg:inline-flex items-center justify-center px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer">
              Become a Member
            </button>
            <button type="button" onClick={() => setMobileOpen((v) => !v)} aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={mobileOpen} className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer">
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
        {mobileOpen && (
          <div className="lg:hidden bg-white border-b border-slate-200 px-4 sm:px-6 pt-2 pb-6 shadow-lg">
            <nav aria-label="Mobile navigation" className="divide-y divide-slate-100 text-base">
              <a href="#departments" onClick={() => setMobileOpen(false)} className="flex items-center min-h-12 text-slate-800 hover:text-amber-700">Departments &amp; hours</a>
              <a href="#location" onClick={() => setMobileOpen(false)} className="flex items-center min-h-12 text-slate-800 hover:text-amber-700">Location &amp; map</a>
              <a href="#courtesy-van" onClick={() => setMobileOpen(false)} className="flex items-center min-h-12 text-slate-800 hover:text-amber-700">Courtesy van</a>
              <button type="button" onClick={() => { setMobileOpen(false); setHolidayOpen(true); }} className="w-full flex items-center min-h-12 text-left text-slate-800 hover:text-amber-700 cursor-pointer">Holiday hours</button>
              <a href="#message" onClick={() => setMobileOpen(false)} className="flex items-center min-h-12 text-slate-800 hover:text-amber-700">Send a message</a>
            </nav>
            <div className="mt-4 pt-4 border-t border-slate-200 flex flex-col gap-3">
              <a href={CLUB_INFO.phoneHref} className="inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-sm font-semibold tabular-nums">
                <Phone className="w-4 h-4 text-amber-700" />
                Call {CLUB_INFO.phoneDisplay}
              </a>
              <button type="button" onClick={() => selectTopic('Membership enquiry')} className="inline-flex items-center justify-center min-h-11 px-4 py-2.5 rounded-lg bg-amber-700 text-white text-sm font-semibold cursor-pointer">
                Become a Member
              </button>
            </div>
          </div>
        )}
      </header>

      {previewDateTime && (
        <div className="on-dark bg-amber-900 text-amber-50 border-b border-amber-800 text-xs sm:text-sm">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-3">
            <p className="tabular-nums">
              <span className="font-semibold">Schedule preview</span>
              <span className="mx-2 text-amber-300" aria-hidden="true">·</span>
              Showing hours as if it were {now.dayLabel} at {now.timeLabel.slice(0, 5)} NZ time.
            </p>
            <button type="button" onClick={() => { setPreviewDateTime(null); showToast('Returned to live New Zealand time.'); }} className="font-semibold underline underline-offset-4 hover:text-amber-200 cursor-pointer">
              Return to live time
            </button>
          </div>
        </div>
      )}

      {noticeVisible && activeNotice && (
        <div className="bg-slate-100 border-b border-slate-200 text-slate-800 text-sm">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex items-center justify-between gap-4">
            <p className="leading-snug">
              <span className="font-semibold text-amber-800">Club notice</span>
              <span className="mx-2 text-slate-400" aria-hidden="true">·</span>
              <span>{activeNotice}</span>
            </p>
            <button type="button" onClick={() => setNoticeVisible(false)} aria-label="Dismiss club notice" className="inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 shrink-0 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {headsUp && (
        <div className="on-dark bg-slate-800 text-slate-100 border-b border-slate-700 text-sm">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <p className="leading-snug">
              <span className="font-semibold text-amber-300">Heads up</span>
              <span className="mx-2 text-slate-500" aria-hidden="true">·</span>
              <span>{headsUp}</span>
            </p>
            <button type="button" onClick={() => setHolidayOpen(true)} className="text-amber-300 hover:text-amber-200 font-semibold underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer">
              View holiday hours
            </button>
          </div>
        </div>
      )}

      <main id="main-content" className="flex-1">
        <section className="on-dark relative bg-slate-900 text-white border-b border-slate-800">
          <div className="hero-grid-pattern">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 sm:pb-20">
              <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pb-8 mb-10 sm:mb-12 border-b border-white/10 text-xs sm:text-sm text-slate-300">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Clock className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                  <span>{previewDateTime ? 'Preview NZ time' : 'New Zealand time'}</span>
                  <span className="text-slate-500" aria-hidden="true">·</span>
                  <time dateTime={`${now.dateStr}T${now.timeLabel}`} className="font-mono tabular-nums text-amber-300 font-medium">
                    {now.dayLabel} · {now.timeLabel} {now.tzLabel}
                  </time>
                </div>
                <div className="flex items-center gap-3 text-xs sm:text-sm">
                  <button type="button" onClick={() => setHolidayOpen(true)} className="text-slate-200 hover:text-amber-300 hover:underline underline-offset-4 whitespace-nowrap cursor-pointer">Holiday hours</button>
                  <span className="text-slate-600" aria-hidden="true">·</span>
                  <button type="button" onClick={openStaff} className="text-slate-300 hover:text-white hover:underline underline-offset-4 whitespace-nowrap cursor-pointer">Staff controls</button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
                <div className="lg:col-span-7 flex flex-col justify-center">
                  <p className="text-sm font-semibold text-amber-300">
                    {CLUB_INFO.streetAddress}, {CLUB_INFO.suburb}
                    <span className="mx-2 text-slate-500 font-normal" aria-hidden="true">·</span>
                    <span className="text-slate-300 font-normal">Open 7 days</span>
                  </p>
                  <h1 className="mt-4 font-display font-semibold text-white tracking-tight leading-[1.08] text-[clamp(2.35rem,4.4vw,3.75rem)]">
                    Contact {CLUB_INFO.shortName}
                  </h1>
                  <p className="mt-5 text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                    Real-time opening status for the Main Club, Indweller Restaurant, and MegaStrike Tenpin Bowling &amp; Arcade. Call any extension directly or send an enquiry to the office.
                  </p>
                  <div className="mt-8 flex flex-wrap items-center gap-6">
                    <a href={CLUB_INFO.phoneHref} className="inline-flex items-center justify-center gap-2.5 px-6 py-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-semibold whitespace-nowrap tabular-nums">
                      <Phone className="w-4 h-4" aria-hidden="true" />
                      Call {CLUB_INFO.phoneDisplay}
                    </a>
                    <a href="#message" className="inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-amber-300 underline underline-offset-4 whitespace-nowrap">
                      Send a message
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                <div className="lg:col-span-5 flex">
                  <div className="w-full rounded-2xl bg-slate-800/80 border border-white/10 p-6 sm:p-7 flex flex-col justify-between">
                    <div>
                      <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-white/10">
                        <h2 className="font-sans text-sm font-semibold text-white">Live department status</h2>
                        <span className="text-xs text-slate-400 tabular-nums">{now.dayLabel}</span>
                      </div>
                      <ul className="divide-y divide-white/10">
                        {DEPARTMENTS.map((dept) => {
                          const st = statuses[dept.id];
                          const cls = st.kind === 'open' ? 'text-emerald-400' : st.kind === 'soon' ? 'text-amber-300' : 'text-rose-300';
                          return (
                            <li key={dept.id}>
                              <a href={`#dept-${dept.id}`} className="py-4 flex items-start justify-between gap-4 group">
                                <div className="min-w-0">
                                  <span className="block text-sm font-semibold text-white group-hover:text-amber-300">{dept.shortName}</span>
                                  <span className="block text-xs font-mono text-slate-400 tabular-nums mt-0.5">{dept.primaryExt}</span>
                                </div>
                                <div className="text-right shrink-0">
                                  <span className={`inline-flex items-center justify-end gap-1.5 text-sm font-semibold tabular-nums ${cls}`}>
                                    {renderStatusIcon(st.kind, true)}
                                    {st.kind === 'open' ? 'Open now' : st.kind === 'soon' ? 'Closing soon' : st.label.startsWith('Opens') ? st.label : 'Closed'}
                                  </span>
                                  <span className="block text-xs text-slate-300 tabular-nums mt-0.5">{st.detail}</span>
                                </div>
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                    <div className="pt-4 mt-2 border-t border-white/10 flex items-center justify-between gap-4 text-xs">
                      <span className="text-slate-300 leading-snug">
                        <span className="font-semibold text-white">Courtesy van</span>
                        <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
                        {vanActive ? 'Scheduled tonight — ask at the bar when you arrive' : 'Runs Thursday – Sunday evenings (next service Thursday)'}
                      </span>
                      <a href="#courtesy-van" className="text-amber-300 hover:text-amber-200 font-semibold underline underline-offset-4 whitespace-nowrap shrink-0">Details</a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="departments" aria-labelledby="departments-heading" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 scroll-mt-16">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-sm font-semibold text-amber-700">Directory</p>
              <h2 id="departments-heading" className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight">Departments &amp; direct lines</h2>
            </div>
            <p className="text-sm text-slate-600 tabular-nums">
              Main switchboard <a href={CLUB_INFO.phoneHref} className="font-semibold text-slate-900 hover:text-amber-700 underline underline-offset-4">{CLUB_INFO.phoneDisplay}</a>
              <span className="mx-2 text-slate-400" aria-hidden="true">·</span>
              <button type="button" onClick={() => setHolidayOpen(true)} className="font-semibold text-amber-700 hover:text-amber-800 underline underline-offset-4 cursor-pointer">Holiday hours</button>
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            {DEPARTMENTS.map((dept) => {
              const st = statuses[dept.id];
              const cls = st.kind === 'open' ? 'text-emerald-700' : st.kind === 'soon' ? 'text-amber-800' : 'text-rose-700';
              return (
                <article key={dept.id} id={`dept-${dept.id}`} className="p-6 sm:p-8 flex flex-col scroll-mt-20">
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-mono text-xs text-slate-400 tabular-nums pt-0.5">{dept.index}</span>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold text-right tabular-nums ${cls}`}>
                      {renderStatusIcon(st.kind, false)}
                      {st.label}
                    </span>
                  </div>
                  <h3 className="mt-4 font-display text-2xl font-semibold text-slate-900 tracking-tight leading-snug">{dept.name}</h3>
                  <p className="mt-1 text-sm text-slate-600 tabular-nums">{st.detail}</p>
                  {st.contextNote && <p className="mt-2.5 text-xs font-semibold text-amber-800 leading-relaxed">{st.contextNote}</p>}
                  <p className="mt-3 text-sm text-slate-600 leading-relaxed">{dept.subtitle}</p>
                  <div className="mt-6 border-y border-slate-200 divide-y divide-slate-200">
                    {dept.contacts.map((c) =>
                      c.type === 'email' ? (
                        <button
                          key={c.label}
                          type="button"
                          onClick={() => {
                            handleCopy(c.value, 'Email address copied to clipboard.');
                            setCopiedEmail(true);
                            window.setTimeout(() => setCopiedEmail(false), 2200);
                          }}
                          className="w-full py-3.5 flex items-center justify-between gap-3 text-left group cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="block text-xs text-slate-500">{c.label}</span>
                            <span className="block text-sm font-semibold text-slate-900 group-hover:text-amber-800 truncate">{c.value}</span>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 group-hover:text-amber-800 whitespace-nowrap shrink-0">
                            {copiedEmail ? <><Check className="w-3.5 h-3.5 text-emerald-700" /><span className="text-emerald-700">Copied</span></> : <><Copy className="w-3.5 h-3.5" />Copy</>}
                          </span>
                        </button>
                      ) : (
                        <a key={c.label} href={c.href} className="py-3.5 flex items-center justify-between gap-3 group">
                          <div className="min-w-0">
                            <span className="block text-xs text-slate-500">{c.label}</span>
                            <span className="block text-sm font-semibold text-slate-900 group-hover:text-amber-800 tabular-nums">
                              {c.value}
                              {c.sublabel && <span className="font-normal text-slate-500 ml-1.5">({c.sublabel})</span>}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap shrink-0"><Phone className="w-3.5 h-3.5" />Call</span>
                        </a>
                      ),
                    )}
                  </div>
                  <div className="mt-6">
                    <h4 className="text-xs font-semibold text-slate-500 mb-3">Normal hours</h4>
                    <dl className="space-y-2 text-sm tabular-nums">
                      {dept.scheduleRows.map((row) => {
                        const isToday = row.dayIndices.includes(now.day);
                        return (
                          <div key={row.days} className="flex items-baseline justify-between gap-4">
                            <dt className={isToday ? 'font-semibold text-slate-900' : 'text-slate-600'}>
                              {row.days}
                              {isToday && <span className="ml-1.5 text-xs font-normal text-amber-700">(today)</span>}
                            </dt>
                            <dd className={`${row.isClosed ? 'font-semibold text-rose-700' : isToday ? 'font-semibold text-slate-900' : 'text-slate-700'} text-right`}>{row.hours}</dd>
                          </div>
                        );
                      })}
                    </dl>
                    <p className="mt-4 text-xs text-slate-500 leading-relaxed">{dept.footnote}</p>
                  </div>
                  <div className="mt-auto pt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                    {dept.secondaryAction.topic ? (
                      <button type="button" onClick={() => selectTopic(dept.secondaryAction.topic!)} className="font-semibold text-amber-700 hover:text-amber-800 underline underline-offset-4 cursor-pointer whitespace-nowrap">
                        {dept.secondaryAction.label}
                      </button>
                    ) : (
                      <a href={dept.secondaryAction.href} className="font-semibold text-amber-700 hover:text-amber-800 underline underline-offset-4 whitespace-nowrap">{dept.secondaryAction.label}</a>
                    )}
                    {dept.id === 'club' && (
                      <a href={CLUB_INFO.facebookUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 underline underline-offset-4 whitespace-nowrap">
                        Facebook<ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <section id="location" aria-labelledby="location-heading" className="bg-white border-y border-slate-200 py-16 sm:py-20 scroll-mt-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between">
              <div>
                <p className="text-sm font-semibold text-amber-700">Find us</p>
                <h2 id="location-heading" className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight">{CLUB_INFO.streetAddress}, {CLUB_INFO.suburb}</h2>
                <p className="mt-4 text-base text-slate-600 leading-relaxed">
                  A short walk from the Pukekohe town centre with free on-site parking. Enter through the main doors on Nelson Street; Indweller Restaurant is at the rear of the main building, and MegaStrike is inside the bowls complex.
                </p>
                <dl className="mt-6 border-y border-slate-200 divide-y divide-slate-200 text-sm">
                  <div className="py-3.5 flex items-baseline justify-between gap-4"><dt className="text-slate-500">Address</dt><dd className="text-slate-900 font-semibold text-right">{CLUB_INFO.streetAddress}, {CLUB_INFO.suburb}, {CLUB_INFO.cityPostcode}</dd></div>
                  <div className="py-3.5 flex items-baseline justify-between gap-4"><dt className="text-slate-500">Phone</dt><dd className="text-right tabular-nums"><a href={CLUB_INFO.phoneHref} className="font-semibold text-slate-900 hover:text-amber-700 underline underline-offset-4">{CLUB_INFO.phoneDisplay}</a></dd></div>
                  <div className="py-3.5 flex items-baseline justify-between gap-4"><dt className="text-slate-500">Email</dt><dd className="text-right min-w-0"><a href={`mailto:${CLUB_INFO.email}`} className="font-semibold text-slate-900 hover:text-amber-700 underline underline-offset-4 break-all">{CLUB_INFO.email}</a></dd></div>
                  <div className="py-3.5 flex items-baseline justify-between gap-4"><dt className="text-slate-500">Parking</dt><dd className="text-slate-700 text-right">Free on-site car park</dd></div>
                </dl>
                <div className="mt-6 flex flex-wrap items-center gap-5">
                  <a href={CLUB_INFO.mapsDirectionsUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold whitespace-nowrap">
                    Get directions<ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      handleCopy(CLUB_INFO.fullAddress, 'Club address copied to clipboard.');
                      setCopiedAddress(true);
                      window.setTimeout(() => setCopiedAddress(false), 2200);
                    }}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900 underline underline-offset-4 cursor-pointer whitespace-nowrap"
                  >
                    {copiedAddress ? <><Check className="w-4 h-4 text-emerald-700" /><span className="text-emerald-700">Address copied</span></> : <><Copy className="w-4 h-4" />Copy address</>}
                  </button>
                </div>
              </div>
              <div id="courtesy-van" className="mt-8 rounded-xl bg-slate-50 border border-slate-200 p-6 scroll-mt-24">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-base font-semibold text-slate-900">Courtesy van</h3>
                  <span className={`text-xs font-semibold ${vanActive ? 'text-emerald-700' : 'text-slate-600'}`}>{vanActive ? 'Scheduled tonight' : 'Thu – Sun evenings'}</span>
                </div>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                  Available for members and their guests on Thursday to Sunday evenings across Pukekohe and nearby surrounding areas. Availability depends on a driver being on shift — please speak with bar staff when you arrive or phone ahead to confirm pickup times and fares.
                </p>
                <a href="tel:+6492388404,3" className="mt-4 inline-flex items-center text-sm font-semibold text-amber-700 hover:text-amber-800 underline underline-offset-4 tabular-nums">
                  Ask at the main bar · 09 238 8404 (ext 3)
                </a>
              </div>
            </div>
            <div className="lg:col-span-7 flex">
              <div className="relative w-full min-h-[380px] sm:min-h-[440px] lg:min-h-full rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                <div className="map-grid-pattern absolute inset-0 flex flex-col items-center justify-center p-8 text-center">
                  <p className="font-display text-xl font-semibold text-slate-900">{CLUB_INFO.name}</p>
                  <p className="mt-1 text-sm text-slate-600">{CLUB_INFO.fullAddress}</p>
                  <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">{CLUB_INFO.coordinates}</p>
                  <a href={CLUB_INFO.mapsDirectionsUrl} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 underline underline-offset-4">
                    Open in Google Maps<ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </a>
                </div>
                <iframe title="Map showing Pukekohe Cosmopolitan Club, 78 Nelson Street, Pukekohe" src={CLUB_INFO.mapsEmbedUrl} className="relative z-10 w-full h-full min-h-[380px] sm:min-h-[440px] border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />
              </div>
            </div>
          </div>
        </section>

        <section id="message" aria-labelledby="message-heading" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 scroll-mt-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-5">
              <p className="text-sm font-semibold text-amber-700">Enquiries</p>
              <h2 id="message-heading" className="mt-1.5 font-display text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight">Send us a message</h2>
              <p className="mt-4 text-base text-slate-600 leading-relaxed">
                Interested in joining the club, hiring a function room, booking a table, or organising a bowling group? Complete the form to open your email app with your message ready to send to the office.
              </p>
              <div className="mt-7 border-y border-slate-200 divide-y divide-slate-200">
                {CONTACT_TOPICS.slice(0, 4).map((t) => (
                  <button key={t} type="button" onClick={() => selectTopic(t)} className="w-full py-3 flex items-center justify-between text-left text-sm cursor-pointer">
                    <span className={selectedTopic === t ? 'font-semibold text-amber-800' : 'text-slate-700'}>{t}</span>
                    <span className={`text-xs ${selectedTopic === t ? 'font-semibold text-amber-700' : 'text-slate-400'}`}>{selectedTopic === t ? 'Selected' : 'Select'}</span>
                  </button>
                ))}
              </div>
              <p className="mt-6 text-sm text-slate-600">
                Prefer to talk? Call the club office on <a href="tel:+6492388404,1" className="font-semibold text-slate-900 hover:text-amber-700 underline underline-offset-4 tabular-nums">09 238 8404 (ext 1)</a>, Monday to Friday.
              </p>
            </div>
            <div className="lg:col-span-7">
              <form onSubmit={onSubmit} noValidate className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label htmlFor="cf-name" className="block text-sm font-semibold text-slate-800 mb-1.5">Your name <span className="text-rose-700">*</span></label>
                    <input ref={nameRef} id="cf-name" type="text" required value={name} onChange={(e) => { setName(e.target.value); setErrors((p) => ({ ...p, name: undefined })); }} placeholder="Jane Smith" className={`w-full min-h-11 px-3.5 py-2.5 rounded-lg border bg-white text-sm outline-none ${errors.name ? 'border-rose-500' : 'border-slate-300 focus:border-amber-700'}`} />
                    {errors.name && <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-700">{errors.name}</p>}
                  </div>
                  <div>
                    <label htmlFor="cf-phone" className="block text-sm font-semibold text-slate-800 mb-1.5">Phone <span className="font-normal text-slate-500">(optional)</span></label>
                    <input id="cf-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="021 123 4567" className="w-full min-h-11 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm tabular-nums outline-none focus:border-amber-700" />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label htmlFor="cf-email" className="block text-sm font-semibold text-slate-800 mb-1.5">Email <span className="text-rose-700">*</span></label>
                    <input id="cf-email" type="email" required value={email} onChange={(e) => { setEmail(e.target.value); setErrors((p) => ({ ...p, email: undefined })); }} placeholder="you@example.com" className={`w-full min-h-11 px-3.5 py-2.5 rounded-lg border bg-white text-sm outline-none ${errors.email ? 'border-rose-500' : 'border-slate-300 focus:border-amber-700'}`} />
                    {errors.email && <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-700">{errors.email}</p>}
                  </div>
                  <div>
                    <label htmlFor="cf-topic" className="block text-sm font-semibold text-slate-800 mb-1.5">Topic</label>
                    <select id="cf-topic" value={selectedTopic} onChange={(e) => { setSelectedTopic(e.target.value as ContactTopic); setPrepared(null); }} className="w-full min-h-11 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:border-amber-700">
                      {CONTACT_TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="cf-message" className="block text-sm font-semibold text-slate-800 mb-1.5">Message <span className="text-rose-700">*</span></label>
                  <textarea id="cf-message" rows={5} required value={message} onChange={(e) => { setMessage(e.target.value); setErrors((p) => ({ ...p, message: undefined })); }} placeholder="How can we help?" className={`w-full px-3.5 py-2.5 rounded-lg border bg-white text-sm outline-none resize-y ${errors.message ? 'border-rose-500' : 'border-slate-300 focus:border-amber-700'}`} />
                  {errors.message && <p role="alert" className="mt-1.5 text-xs font-semibold text-rose-700">{errors.message}</p>}
                </div>
                {prepared && (
                  <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
                    <p className="font-semibold">Your email draft is ready.</p>
                    <p className="mt-1 text-emerald-900">If your email app did not open automatically, copy the message below and send it to <span className="font-semibold">{CLUB_INFO.email}</span>.</p>
                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      <button type="button" onClick={() => { handleCopy(prepared.text, 'Full enquiry copied.'); setCopiedDraft(true); window.setTimeout(() => setCopiedDraft(false), 2200); }} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-emerald-300 text-emerald-900 text-xs font-semibold cursor-pointer">
                        {copiedDraft ? <><Check className="w-3.5 h-3.5" />Copied</> : <><Copy className="w-3.5 h-3.5" />Copy message text</>}
                      </button>
                      <a href={prepared.href} className="text-xs font-semibold text-emerald-900 underline underline-offset-4">Try opening email app again</a>
                    </div>
                  </div>
                )}
                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <button type="submit" className="inline-flex items-center justify-center gap-2 min-h-11 px-6 py-3 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-sm font-semibold whitespace-nowrap cursor-pointer">
                    <Send className="w-4 h-4" />Open email &amp; send
                  </button>
                  <p className="text-xs text-slate-500 sm:text-right">Nothing is stored on this website — opens your email app addressed to {CLUB_INFO.email}.</p>
                </div>
              </form>
            </div>
          </div>
        </section>
      </main>

      <footer className="on-dark bg-slate-900 text-slate-300 border-t border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-10">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
            <div className="md:col-span-5">
              <a href="#top" className="font-display text-lg font-semibold text-white hover:text-amber-300">{CLUB_INFO.name}</a>
              <p className="mt-3 text-sm text-slate-400 leading-relaxed max-w-sm">
                {CLUB_INFO.streetAddress}, {CLUB_INFO.suburb}, {CLUB_INFO.cityPostcode}. A welcoming local social club with a main bar, Indweller Restaurant, cue sports, darts, gaming, and MegaStrike Tenpin Bowling &amp; Arcade.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-5 text-sm">
                <a href={CLUB_INFO.websiteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-slate-200 hover:text-amber-300 underline underline-offset-4">Main website<ArrowUpRight className="w-3.5 h-3.5" /></a>
                <a href={CLUB_INFO.facebookUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-slate-200 hover:text-amber-300 underline underline-offset-4">Facebook<ArrowUpRight className="w-3.5 h-3.5" /></a>
              </div>
            </div>
            <div className="md:col-span-3">
              <h2 className="font-sans text-sm font-semibold text-white">Direct contact</h2>
              <ul className="mt-4 space-y-2.5 text-sm tabular-nums">
                <li>
                  <a href={CLUB_INFO.phoneHref} className="text-slate-200 hover:text-amber-300 font-semibold">{CLUB_INFO.phoneDisplay}</a>
                  <span className="block text-xs text-slate-400 mt-0.5">Ext 1 Office · 2 Bowling · 3 Bar · 4 Dining</span>
                </li>
                <li><a href={`mailto:${CLUB_INFO.email}`} className="text-slate-300 hover:text-amber-300 break-all">{CLUB_INFO.email}</a></li>
                <li className="text-slate-400">{CLUB_INFO.streetAddress}, {CLUB_INFO.suburb}</li>
              </ul>
            </div>
            <div className="md:col-span-2">
              <h2 className="font-sans text-sm font-semibold text-white">Normal hours</h2>
              <ul className="mt-4 space-y-2 text-sm text-slate-400 tabular-nums">
                <li><span className="block text-slate-200">Main Club</span>11:30 am – late</li>
                <li><span className="block text-slate-200">Indweller</span>Wed–Sun, 12 – 8 pm</li>
                <li><span className="block text-slate-200">MegaStrike</span>7 days (from 10/11 am)</li>
              </ul>
            </div>
            <div className="md:col-span-2">
              <h2 className="font-sans text-sm font-semibold text-white">Page links</h2>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><a href="#departments" className="text-slate-300 hover:text-amber-300">Departments</a></li>
                <li><a href="#location" className="text-slate-300 hover:text-amber-300">Location &amp; map</a></li>
                <li><a href="#courtesy-van" className="text-slate-300 hover:text-amber-300">Courtesy van</a></li>
                <li><button type="button" onClick={() => setHolidayOpen(true)} className="text-slate-300 hover:text-amber-300 cursor-pointer">Holiday hours</button></li>
                <li><button type="button" onClick={openStaff} className="text-slate-400 hover:text-white cursor-pointer">Staff controls</button></li>
              </ul>
            </div>
          </div>
          <div className="mt-12 pt-6 border-t border-white/10 text-xs text-slate-400 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 tabular-nums">
            <p>&copy; {now.year} {CLUB_INFO.name}. All rights reserved.</p>
            <p>Opening times are a guide — closing times may vary based on patronage.</p>
          </div>
        </div>
      </footer>

      {holidayOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="holiday-modal-title">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setHolidayOpen(false)} aria-hidden="true" />
          <div className="relative w-full sm:max-w-lg max-h-[88vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-amber-700">Seasonal schedule</p>
                <h2 id="holiday-modal-title" className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-slate-900">Holiday hours</h2>
              </div>
              <button type="button" onClick={() => setHolidayOpen(false)} aria-label="Close holiday hours" className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <p className="mt-3 text-sm text-slate-600">Special dates below override our normal hours. If a date is not listed, regular trading hours apply.</p>
            <ul className="mt-6 border-y border-slate-200 divide-y divide-slate-200">
              {visibleHolidays.length === 0 ? (
                <li className="py-6 text-sm text-slate-500">No upcoming special dates are listed — normal hours apply.</li>
              ) : (
                visibleHolidays.map((item) => (
                  <li key={item.id} className={`py-4 flex items-start justify-between gap-4 ${item.isPast ? 'opacity-60' : ''}`}>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{item.dateLabel}{item.isPast ? ' · Past' : ''}</p>
                      <p className="mt-1.5 text-xs text-slate-600">{item.note}</p>
                    </div>
                    <span className={`text-xs font-semibold whitespace-nowrap shrink-0 pt-0.5 ${item.statusKind === 'closed' ? 'text-rose-700' : item.statusKind === 'special' ? 'text-amber-800' : 'text-slate-700'}`}>{item.statusLabel}</span>
                  </li>
                ))
              )}
            </ul>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
              <p>Please phone <a href={CLUB_INFO.phoneHref} className="font-semibold text-slate-800 underline underline-offset-4 tabular-nums">{CLUB_INFO.phoneDisplay}</a> to confirm.</p>
              {pastCount > 0 && (
                <button type="button" onClick={() => setShowPast((v) => !v)} className="font-semibold text-amber-700 underline underline-offset-4 cursor-pointer">
                  {showPast ? 'Hide past dates' : `Show past dates (${pastCount})`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {staffOpen && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="staff-drawer-title">
          <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setStaffOpen(false)} aria-hidden="true" />
          <aside className="relative w-full sm:max-w-md h-full overflow-y-auto bg-white border-l border-slate-200 p-6 sm:p-8 shadow-2xl flex flex-col">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-amber-700">Internal preview</p>
                <h2 id="staff-drawer-title" className="mt-1 font-display text-2xl font-semibold text-slate-900">Staff controls</h2>
              </div>
              <button type="button" onClick={() => setStaffOpen(false)} aria-label="Close staff controls" className="w-10 h-10 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 border border-slate-200 p-4 text-xs text-slate-700 leading-relaxed">
              <p className="font-semibold text-slate-900 mb-1">Local preview only — not a live website switch.</p>
              Changes save only to this browser so you can preview updates. To publish for all visitors, update <code className="font-mono">DEFAULT_NOTICE</code> or <code className="font-mono">HOLIDAY_ENTRIES</code> in the single-file <code className="font-mono">ai-studios.html</code> copy.
            </div>
            <div className="mt-6 space-y-7 flex-1">
              <div>
                <div className="flex items-baseline justify-between gap-2 mb-1.5">
                  <label htmlFor="staff-notice-input" className="text-sm font-semibold text-slate-900">Banner notice text</label>
                  {!noticeVisible && <button type="button" onClick={() => setNoticeVisible(true)} className="text-xs font-semibold text-amber-700 underline underline-offset-4 cursor-pointer">Show dismissed bar</button>}
                </div>
                <textarea id="staff-notice-input" rows={3} value={noticeDraft} onChange={(e) => setNoticeDraft(e.target.value)} className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm outline-none focus:border-amber-700" />
                <div className="mt-2.5 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-500 tabular-nums">{noticeDraft.trim().length} characters</span>
                  <button type="button" onClick={() => updateOverrides({ ...overrides, notice: noticeDraft.trim() === DEFAULT_NOTICE ? '' : noticeDraft.trim() }, 'Notice updated for this browser only.', true)} className="px-4 py-2 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold cursor-pointer">Apply notice</button>
                </div>
              </div>
              <div className="pt-6 border-t border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Close early today</h3>
                <ul className="mt-3 border-y border-slate-200 divide-y divide-slate-200">
                  {DEPARTMENTS.map((dept) => {
                    const isEarly = activeEarly.includes(dept.id);
                    return (
                      <li key={dept.id} className="py-2.5 flex items-center justify-between gap-3">
                        <span className="text-sm text-slate-800">{dept.shortName}</span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextDepts = isEarly ? activeEarly.filter((id) => id !== dept.id) : [...activeEarly, dept.id];
                            updateOverrides({ ...overrides, closedEarlyDate: nextDepts.length > 0 ? now.dateStr : null, closedEarlyDepts: nextDepts }, isEarly ? `${dept.shortName} returned to normal hours.` : `${dept.shortName} marked closed for today.`);
                          }}
                          className={`px-3 py-1.5 rounded-md text-xs font-semibold border cursor-pointer ${isEarly ? 'bg-rose-50 border-rose-300 text-rose-800' : 'bg-white border-slate-300 text-slate-700'}`}
                        >
                          {isEarly ? 'Closed early' : 'Normal schedule'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="pt-6 border-t border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Quick single-day closure</h3>
                <div className="mt-3 space-y-2.5">
                  <div className="flex gap-2">
                    <input type="date" aria-label="Closure date" value={closureDate} onChange={(e) => { setClosureDate(e.target.value); setClosureError(''); }} className="flex-1 min-h-10 px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums" />
                    <button
                      type="button"
                      onClick={() => {
                        if (!closureDate) { setClosureError('Choose a date first.'); return; }
                        const next = [...overrides.closures.filter((c) => c.date !== closureDate), { date: closureDate, reason: closureReason.trim() || undefined }].sort((a, b) => a.date.localeCompare(b.date));
                        updateOverrides({ ...overrides, closures: next }, `${prettyDate(closureDate)} marked closed.`);
                        setClosureDate('');
                        setClosureReason('');
                      }}
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                  <input type="text" value={closureReason} onChange={(e) => setClosureReason(e.target.value)} placeholder="Reason (optional)" className="w-full min-h-10 px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                  {closureError && <p role="alert" className="text-xs font-semibold text-rose-700">{closureError}</p>}
                </div>
                {overrides.closures.length > 0 && (
                  <ul className="mt-4 border-y border-slate-200 divide-y divide-slate-200 text-sm">
                    {overrides.closures.map((c) => (
                      <li key={c.date} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="block font-semibold text-slate-900 tabular-nums">{prettyDate(c.date)}</span>
                          {c.reason && <span className="block text-xs text-slate-500 truncate">{c.reason}</span>}
                        </div>
                        <button type="button" onClick={() => updateOverrides({ ...overrides, closures: overrides.closures.filter((x) => x.date !== c.date) }, 'Removed local closure.')} className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 cursor-pointer"><Trash2 className="w-3.5 h-3.5" />Remove</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="pt-6 border-t border-slate-200">
                <div className="flex items-baseline justify-between gap-2">
                  <label htmlFor="staff-preview-dt" className="text-sm font-semibold text-slate-900">Preview NZ date &amp; time</label>
                  {previewDateTime && <button type="button" onClick={() => setPreviewDateTime(null)} className="text-xs font-semibold text-amber-700 underline cursor-pointer">Return to live</button>}
                </div>
                <input id="staff-preview-dt" type="datetime-local" value={previewDateTime ?? ''} onChange={(e) => setPreviewDateTime(e.target.value || null)} className="mt-2.5 w-full min-h-10 px-3 py-2 rounded-lg border border-slate-300 text-sm tabular-nums" />
              </div>
              <div className="pt-6 border-t border-slate-200">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <h3 className="text-sm font-semibold text-slate-900">Overrides JSON</h3>
                  <button type="button" onClick={() => handleCopy(jsonPreview, 'Overrides JSON copied to clipboard.')} className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 underline cursor-pointer"><Copy className="w-3.5 h-3.5" />Copy JSON</button>
                </div>
                <pre className="p-3.5 rounded-xl bg-slate-900 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-48">{jsonPreview}</pre>
              </div>
            </div>
            <div className="mt-8 pt-5 border-t border-slate-200">
              {confirmReset ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-800">Clear all local overrides?</span>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setConfirmReset(false)} className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer">Cancel</button>
                    <button
                      type="button"
                      onClick={() => {
                        try { window.localStorage.removeItem(STAFF_STORAGE_KEY); } catch { /* ignore */ }
                        setOverrides({ ...EMPTY_OVERRIDES });
                        setPreviewDateTime(null);
                        setNoticeDraft(DEFAULT_NOTICE);
                        setNoticeVisible(true);
                        setConfirmReset(false);
                        showToast('Reset to site default notice and hours.');
                      }}
                      className="px-3 py-2 rounded-lg bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Confirm reset
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmReset(true)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-700 hover:underline cursor-pointer">
                  <RotateCcw className="w-4 h-4" />Reset to site defaults
                </button>
              )}
            </div>
          </aside>
        </div>
      )}

      <div role="status" aria-live="polite" className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] max-w-[calc(100vw-2rem)] px-4 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium shadow-lg transition-opacity duration-200 pointer-events-none ${toast ? 'opacity-100' : 'opacity-0'}`}>
        {toast ?? ''}
      </div>
    </div>
  );
}

export default App;
