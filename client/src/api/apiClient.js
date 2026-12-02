import axios from 'axios'

const baseURL = import.meta.env.VITE_API_URL

export const publicApi = axios.create({ baseURL })

export const authenticatedApi = axios.create({ baseURL })

authenticatedApi.interceptors.request.use((config) => {
  const accessToken = window.localStorage.getItem('accessToken')

  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }

  return config
})
