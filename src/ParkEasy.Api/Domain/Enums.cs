namespace ParkEasy.Api.Domain;

public enum UserRole { Employee, Admin }

public enum ReservationStatus { Pending, Confirmed, Cancelled, Expired, Declined }

public enum ReservationSource { Direct, Waitlist }

public enum WaitlistStatus { Waiting, Offered, Fulfilled, Expired, Cancelled, Superseded }
