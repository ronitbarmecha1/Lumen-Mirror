import type { StudioSample } from '../types/mirror';

export const STUDIO_SAMPLES: StudioSample[] = [
  {
    id: 'seed-maya-lin',
    name: 'Maya Lin',
    role: 'Product Lead',
    expressionNote: 'Enrolled team · Smiling',
    imageUrl: '/src/assets/images/team_maya_lin_1795767286599.jpg',
    isTeamSeed: true,
    defaultGreeting: 'Design review starts at 10:30 in Studio B.',
  },
  {
    id: 'seed-devon-okafor',
    name: 'Devon Okafor',
    role: 'Vision Engineer',
    expressionNote: 'Enrolled team · Neutral',
    imageUrl: '/src/assets/images/team_devon_okafor_1795767296127.jpg',
    isTeamSeed: true,
    defaultGreeting: 'Model weights calibrated and running locally.',
  },
  {
    id: 'seed-elena-morales',
    name: 'Elena Morales',
    role: 'Creative Director',
    expressionNote: 'Enrolled team · Surprised',
    imageUrl: '/src/assets/images/team_elena_morales_1795767298774.jpg',
    isTeamSeed: true,
    defaultGreeting: 'Prototype showcase is live on the main floor.',
  },
  {
    id: 'seed-henrik-lind',
    name: 'Henrik Lind',
    role: 'Hardware Architect',
    expressionNote: 'Enrolled team · Somber',
    imageUrl: '/src/assets/images/team_henrik_lind_1795767298744.jpg',
    isTeamSeed: true,
    defaultGreeting: 'Bench 04 optical sensor readings are ready.',
  },
  {
    id: 'sample-visitor',
    name: 'Guest Portrait',
    role: 'Not enrolled',
    expressionNote: 'Unenrolled visitor test',
    imageUrl: '/src/assets/images/visitor_sample_1795767298879.jpg',
    isTeamSeed: false,
    defaultGreeting: '',
  },
];
