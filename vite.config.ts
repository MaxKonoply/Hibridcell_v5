import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({base:'./',plugins:[react()],build:{rollupOptions:{output:{manualChunks:{three:['three'],react:['react','react-dom'],scene:['@react-three/fiber','@react-three/drei']}}},chunkSizeWarningLimit:800}});
