export const mobileCases = [
  'Sign-in screen shows both credential fields',
  'Empty email prevents keyboard submission',
  'Repeated Enter sends one login request',
  'Rejected credentials show an error',
  'Create an account opens customer registration',
  'Registration links back to sign-in'
];

export const cases = {
  mobile: mobileCases,
  admin: ['Open the admin user directory', 'Find a customer by email', 'Show an empty result for an unknown user'],
  delivery: ['Open delivery partner registration', 'Check the application requirements', 'Return to partner sign-in']
};
