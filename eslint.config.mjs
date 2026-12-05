import next from 'eslint-config-next/core-web-vitals';
const config = [...next, { ignores: ['.next/**', '.afterboard-jdk/**', 'next-env.d.ts', 'public/engine/**'] }];
export default config;
