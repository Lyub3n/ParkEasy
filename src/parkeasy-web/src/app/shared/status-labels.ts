export interface StatusLabel {
  text: string;
  icon: string;
}

const NEUTRAL_ICON = 'help';

const RESERVATION: Record<string, StatusLabel> = {
  Pending: { text: 'Предложена', icon: 'schedule' },
  Confirmed: { text: 'Потвърдена', icon: 'check_circle' },
  Cancelled: { text: 'Отказана', icon: 'cancel' },
  Expired: { text: 'Изтекла оферта', icon: 'timer_off' },
  Declined: { text: 'Отказана оферта', icon: 'block' },
};

const WAITLIST: Record<string, StatusLabel> = {
  Waiting: { text: 'Чакате', icon: 'hourglass_empty' },
  Offered: { text: 'Предложено място', icon: 'schedule' },
  Fulfilled: { text: 'Изпълнено', icon: 'check_circle' },
  Cancelled: { text: 'Отписана', icon: 'cancel' },
  Expired: { text: 'Изтекла', icon: 'timer_off' },
  Superseded: { text: 'Заменена', icon: 'swap_horiz' },
};

function lookup(map: Record<string, StatusLabel>, status: string): StatusLabel {
  return Object.prototype.hasOwnProperty.call(map, status)
    ? map[status]
    : { text: status, icon: NEUTRAL_ICON };
}

export function reservationStatusLabel(status: string): StatusLabel {
  return lookup(RESERVATION, status);
}

export function waitlistStatusLabel(status: string): StatusLabel {
  return lookup(WAITLIST, status);
}
