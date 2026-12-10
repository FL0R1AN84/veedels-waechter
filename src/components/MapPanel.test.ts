// @vitest-environment jsdom
import { createApp, h, nextTick, ref } from 'vue'
import { expect, it } from 'vitest'
import MapPanel from './MapPanel.vue'

it('preserves Leaflet classes and tiles when toggling location selection', async () => {
  const root = document.createElement('div')
  document.body.appendChild(root)
  const selecting = ref(false)
  const app = createApp({
    render: () => h(MapPanel, {
      location: null, mobility: null, loading: false, error: '', radius: 500,
      selectingLocation: selecting.value, locationError: '',
    }),
  })

  try {
    app.mount(root)
    const map = root.querySelector('.map')!
    expect(map.classList.contains('leaflet-container')).toBe(true)
    expect(map.querySelector('.leaflet-tile-pane')).not.toBeNull()

    selecting.value = true
    await nextTick()
    expect(root.querySelector('.map-wrap')?.classList.contains('map-selecting')).toBe(true)
    expect(map.classList.contains('leaflet-container')).toBe(true)
    expect(map.querySelector('.leaflet-tile-pane')).not.toBeNull()

    selecting.value = false
    await nextTick()
    expect(root.querySelector('.map-wrap')?.classList.contains('map-selecting')).toBe(false)
    expect(map.classList.contains('leaflet-container')).toBe(true)
  } finally {
    app.unmount()
    root.remove()
  }
})
