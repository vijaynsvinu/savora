/** Answers that fill in the required setup steps. */
export const restaurant = {
  business: {
    name: 'Mane Nanna Hotel',
    nameOnBills: null,
    gstin: '29ABCDE1234F1Z5',
  },
  branch: {
    name: 'Main branch',
    address: '12 Temple Road',
    city: 'Mysuru',
    state: 'Karnataka',
    pinCode: '570001',
    phone: '9876543210',
    email: null,
    fssaiNo: '12345678901234',
    upiId: null,
  },
  branchCode: 'MNH',
};
export const tax = {
  tax: {
    gstScheme: 'regular',
    priceMode: 'exclusive',
    roundOff: 'nearest_rupee',
  },
};
export const people = {
  owner: {
    name: 'Ravi',
    phone: '9876500000',
    username: 'ravi',
    password: 'ravi-password-1',
    pin: '1111',
  },
  staff: [
    { name: 'Asha', roleKey: 'cashier', pin: '1234' },
    { name: 'Kumar', roleKey: 'cook', pin: '5678' },
  ],
};
