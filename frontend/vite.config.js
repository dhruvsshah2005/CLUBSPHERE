// frontend/vite.config.js
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react' // <-- Fixed the order here!
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss() 
  ],
})