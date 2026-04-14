import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import { useAuthStore } from '@/stores/authStore.js'

const MatchView = () => import('@/views/MatchView.vue')
const CompareModelosView = () => import('@/views/CompareModelosView.vue')
const CalculadoraView = () => import('@/views/CalculadoraView.vue')
const AreaCondutorView = () => import('@/views/AreaCondutorView.vue')
const LoginView = () => import('@/views/LoginView.vue')
const PerfilView = () => import('@/views/PerfilView.vue')

const routes = [
  { path: '/', name: 'home', component: HomeView },
  { path: '/match', name: 'match', component: MatchView },
  { path: '/compare-modelos', name: 'compare-modelos', component: CompareModelosView },
  { path: '/calculadora', name: 'calculadora', component: CalculadoraView },
  { path: '/login', name: 'login', component: LoginView },
  {
    path: '/perfil',
    name: 'perfil',
    component: PerfilView,
    meta: { requerAuth: true },
  },
  {
    path: '/area-condutor',
    name: 'area-condutor',
    component: AreaCondutorView,
    meta: { requerAuth: true },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    return { top: 0, behavior: 'smooth' }
  },
})

router.beforeEach((to) => {
  const authStore = useAuthStore()
  if (to.meta.requerAuth && !authStore.estaAutenticado) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  return true
})

export default router
