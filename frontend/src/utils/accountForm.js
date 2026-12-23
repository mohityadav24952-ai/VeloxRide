// State of the sign-up and profile forms.
// `form` is flat; toRequest() turns it into what the API expects.
export const emptyAccount = {
  firstname: '', lastname: '', type: 'auto', color: '', plate: '', capacity: 3, upiId: '',
}

export const fromAccount = account => ({
  firstname: account.firstname,
  lastname: account.lastname,
  ...account.vehicle,
  upiId: account.upiId || '',
})

export const toRequest = (role, { firstname, lastname, type, color, plate, capacity, upiId }) => ({
  firstname,
  lastname,
  ...(role === 'captain' && { vehicle: { type, color, plate, capacity: Number(capacity) }, upiId }),
})
