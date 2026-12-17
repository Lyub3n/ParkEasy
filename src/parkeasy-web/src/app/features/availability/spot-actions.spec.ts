import { SpotAvailability } from '../../core/api/availability.models';
import { Reservation, ReservationStatus } from '../../core/api/reservations.models';
import { actionsFor, reservationForSpot } from './spot-actions';

const spot = (state: SpotAvailability['state'], id = 's1'): SpotAvailability => ({
  id,
  label: '1',
  hasEvCharger: false,
  isAccessible: false,
  state,
});

const res = (spotId: string, status: ReservationStatus): Reservation => ({
  id: 'r-' + spotId,
  spotId,
  spotLabel: '1',
  zoneId: 'z',
  zoneName: 'A',
  date: '2027-01-05',
  status,
  source: 'Direct',
  offerExpiresAt: null,
});

describe('actionsFor', () => {
  it('free + no reservation → reserve', () => expect(actionsFor(spot('free'), [])).toEqual(['reserve']));

  it('free + active reservation → alreadyReserved', () => {
    expect(actionsFor(spot('free'), [res('other', 'Confirmed')])).toEqual(['alreadyReserved']);
    expect(actionsFor(spot('free'), [res('other', 'Pending')])).toEqual(['alreadyReserved']);
  });

  it('free + only inactive reservations → reserve', () => {
    expect(actionsFor(spot('free'), [res('other', 'Cancelled'), res('x', 'Expired'), res('y', 'Declined')])).toEqual(['reserve']);
  });

  it('taken → none', () => expect(actionsFor(spot('taken'), [])).toEqual([]));

  it('mine + Confirmed → cancel', () => expect(actionsFor(spot('mine'), [res('s1', 'Confirmed')])).toEqual(['cancel']));

  it('mine + Pending → accept and decline the offer', () =>
    expect(actionsFor(spot('mine'), [res('s1', 'Pending')])).toEqual(['acceptOffer', 'declineOffer']));

  it('offered (offer to another user) → no actions (D-04)', () =>
    expect(actionsFor(spot('offered'), [res('s1', 'Pending')])).toEqual([]));

  it('mine tile ignores a Confirmed reservation of another spot', () => {
    expect(actionsFor(spot('mine'), [res('other', 'Confirmed')])).toEqual([]);
  });

  it('reservationForSpot matches by spotId and only Pending/Confirmed', () => {
    expect(reservationForSpot(spot('mine'), [res('s1', 'Cancelled')])).toBeNull();
    expect(reservationForSpot(spot('mine'), [res('other', 'Confirmed')])).toBeNull();
    expect(reservationForSpot(spot('mine'), [res('s1', 'Confirmed')])?.id).toBe('r-s1');
  });
});
