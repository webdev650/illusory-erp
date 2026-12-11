/**
 * Formats a UTC ISO timestamp in Asia/Kolkata (IST) cleanly.
 */
export const formatIST = (iso, opts = {}) => {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      ...opts,
    });
  } catch {
    return '—';
  }
};

export const formatISTDate = (iso) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
};

export const formatISTTime = (iso) => {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
};

/**
 * Converts an IST YYYY-MM-DD and HH:mm local input into a UTC ISO string.
 */
export const istDateTimeToUtcIso = (dateStr, timeStr) => {
  if (!dateStr || !timeStr) return null;
  const isoIst = `${dateStr}T${timeStr}:00+05:30`;
  const d = new Date(isoIst);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

/**
 * Extracts IST YYYY-MM-DD from UTC ISO timestamp.
 */
export const toISTInputDate = (iso = new Date()) => {
  const d = new Date(new Date(iso).getTime() + 5.5 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
};

/**
 * Returns { drifted, diffMinutes } if device clock differs from server time by > thresholdMs (default 2 min).
 */
export const checkDeviceClockDrift = (serverTimeIso, thresholdMs = 120000) => {
  if (!serverTimeIso) return { drifted: false, diffMinutes: 0 };
  const serverMs = new Date(serverTimeIso).getTime();
  if (Number.isNaN(serverMs)) return { drifted: false, diffMinutes: 0 };
  const diffMs = Math.abs(Date.now() - serverMs);
  return {
    drifted: diffMs > thresholdMs,
    diffMinutes: Math.round(diffMs / 60000),
  };
};
