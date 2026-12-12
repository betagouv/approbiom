import { useEffect, useRef } from 'react'
import L, {
    type LatLngBoundsExpression,
    type LatLngExpression,
    type PolylineOptions,
} from 'leaflet'
import 'leaflet/dist/leaflet.css'
import iconUrl from 'leaflet/dist/images/marker-icon.png'
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png'
import shadowUrl from 'leaflet/dist/images/marker-shadow.png'
import './Map.css'

export type MapMarkerLabel = {
    /** One bold line each. */
    titles: readonly string[]
    subtitle?: string
}

export type MapMarker = {
    position: LatLngExpression
    /** The pin's text alternative, read out by screen readers. */
    alt?: string
    /** Enlarged, with its label shown. */
    selected?: boolean
    /** Shown above the pin while it is hovered or focused, and while selected. */
    label?: MapMarkerLabel
    /** Replaces `label` while the pin is selected but neither hovered nor focused. */
    selectedLabel?: MapMarkerLabel
    /** Also on Enter and Space: the pin is a button. */
    onClick?: () => void
}

export type MapProps = {
    center: LatLngExpression
    markers?: readonly MapMarker[]
    polygons?: {
        latlngs:
            LatLngExpression[] | LatLngExpression[][] | LatLngExpression[][][]
        options?: PolylineOptions
    }[]
    /** 0 (whole world) to 19 (a street): commune 13, département 9. Ignored with `bounds`. */
    zoom?: number
    /** Takes precedence over `center` and `zoom`. */
    bounds?: LatLngBoundsExpression
    /** Pans there, keeping the zoom, each time a new value comes: compared by reference. */
    panTo?: LatLngExpression
}

const DEFAULT_ZOOM = 13

/** Leaflet's own default. */
const DEFAULT_ALT = 'Marker'

/** Above the pins around, which Leaflet stacks by latitude. */
const SELECTED_Z_INDEX_OFFSET = 1000

const markerIcon = L.icon({
    iconUrl,
    iconRetinaUrl,
    shadowUrl,
    iconSize: [25, 41],
    iconAnchor: [12, 41],
    popupAnchor: [1, -34],
    // The pin's top: labels open above it.
    tooltipAnchor: [0, -41],
    shadowSize: [41, 41],
})

/** 1.4 times the pin. */
const enlargedMarkerIcon = L.icon({
    iconUrl,
    iconRetinaUrl,
    shadowUrl,
    iconSize: [35, 57],
    iconAnchor: [17, 57],
    popupAnchor: [1, -48],
    tooltipAnchor: [0, -57],
    shadowSize: [57, 57],
    shadowAnchor: [17, 57],
})

type Pin = {
    marker: L.Marker
    data: MapMarker
    hovered: boolean
    focused: boolean
    /** By Escape, until the pointer or the focus comes back. */
    dismissed: boolean
    /** Of a pending `mouseout`, which the label may still cancel. */
    leaveTimer?: ReturnType<typeof setTimeout>
    onEscape: (event: KeyboardEvent) => void
}

/** Lets the pointer move from the pin up to its label (WCAG 1.4.13). */
const LEAVE_DELAY_MS = 100

// Built from text nodes: the titles come from user data, which Leaflet would
// read as HTML if given as a string.
function renderLabel({ titles, subtitle }: MapMarkerLabel): HTMLElement {
    const label = document.createElement('div')

    titles.forEach((title) => {
        const line = document.createElement('p')
        line.className = 'map__label-title'
        line.textContent = title
        label.append(line)
    })

    if (subtitle !== undefined) {
        const line = document.createElement('p')
        line.className = 'map__label-subtitle'
        line.textContent = subtitle
        label.append(line)
    }

    return label
}

function renderPin(pin: Pin) {
    const { marker, data } = pin
    const selected = data.selected === true
    // A pin with nothing to show nor do stays as it is, as in Ressource.
    const highlighted =
        (pin.hovered || pin.focused) &&
        !pin.dismissed &&
        (data.label !== undefined || data.onClick !== undefined)

    // Leaflet keeps the same <img>, so a focused pin stays focused, but sets
    // its `alt` only when creating it.
    marker.setIcon(highlighted || selected ? enlargedMarkerIcon : markerIcon)
    marker.setZIndexOffset(selected ? SELECTED_Z_INDEX_OFFSET : 0)

    const element = marker.getElement()
    element?.setAttribute('alt', data.alt ?? DEFAULT_ALT)
    if (data.onClick === undefined) {
        element?.removeAttribute('aria-pressed')
    } else {
        element?.setAttribute('aria-pressed', String(selected))
    }

    // WCAG 1.4.13: Escape dismisses it wherever the focus is.
    if (highlighted) {
        document.addEventListener('keydown', pin.onEscape)
    } else {
        document.removeEventListener('keydown', pin.onEscape)
    }

    const label = highlighted
        ? data.label
        : selected
          ? (data.selectedLabel ?? data.label)
          : undefined

    if (label === undefined) {
        marker.closeTooltip()
        return
    }

    marker.setTooltipContent(renderLabel(label))
    marker.openTooltip()
    // Takes the pointer only while it shows for the pin under it: a selected
    // pin's label would otherwise catch the clicks meant for the pins it hides.
    marker
        .getTooltip()
        ?.getElement()
        ?.classList.toggle('map__label--passive', !highlighted)
    // Its tooltip pane is apart from the pins: above the labels around too.
    if (highlighted) marker.getTooltip()?.bringToFront()
}

function removePin(pin: Pin) {
    clearTimeout(pin.leaveTimer)
    document.removeEventListener('keydown', pin.onEscape)
    pin.marker.remove()
}

function createPin(map: L.Map, data: MapMarker): Pin {
    const marker = L.marker(data.position, {
        icon: markerIcon,
        riseOnHover: true,
        // Above the selected pins too.
        riseOffset: 2 * SELECTED_Z_INDEX_OFFSET,
    })
    const pin: Pin = {
        marker,
        data,
        hovered: false,
        focused: false,
        dismissed: false,
        onEscape: (event) => {
            if (event.key !== 'Escape') return
            pin.dismissed = true
            renderPin(pin)
        },
    }
    const enter = () => {
        clearTimeout(pin.leaveTimer)
        if (!pin.hovered) pin.dismissed = false
        pin.hovered = true
        renderPin(pin)
    }
    const leave = () => {
        clearTimeout(pin.leaveTimer)
        pin.leaveTimer = setTimeout(() => {
            pin.hovered = false
            renderPin(pin)
        }, LEAVE_DELAY_MS)
    }

    // Permanent: the pin, not Leaflet, decides when it shows. Interactive: the
    // pointer can rest on it, and Leaflet passes its events on to the pin.
    marker.bindTooltip('', {
        permanent: true,
        interactive: true,
        direction: 'top',
        className: 'map__label',
        opacity: 1,
    })
    marker.on('click', () => pin.data.onClick?.())
    marker.on('mouseover', enter)
    marker.on('mouseout', leave)
    marker.addTo(map)

    const element = marker.getElement()
    element?.addEventListener('focus', () => {
        pin.focused = true
        pin.dismissed = false
        renderPin(pin)
    })
    element?.addEventListener('blur', () => {
        pin.focused = false
        renderPin(pin)
    })
    element?.addEventListener('keydown', (event) => {
        if (
            (event.key === 'Enter' || event.key === ' ') &&
            pin.data.onClick !== undefined
        ) {
            event.preventDefault()
            pin.data.onClick()
        }
    })

    return pin
}

export default function Map({
    center,
    markers,
    polygons,
    zoom = DEFAULT_ZOOM,
    bounds,
    panTo,
}: MapProps) {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const mapRef = useRef<L.Map | null>(null)
    const pinsRef = useRef<Pin[]>([])

    useEffect(() => {
        const defaultCenter: LatLngExpression = [51.505, -0.09]
        const container = containerRef.current
        if (container === null) return

        mapRef.current = L.map(container).setView(defaultCenter, DEFAULT_ZOOM)

        // cf https://cartes.gouv.fr/aide/fr/guides-utilisateur/utiliser-les-services-de-la-geoplateforme/diffusion/wmts/
        const fondTopo = L.tileLayer(
            'https://data.geopf.fr/wmts?' +
                'SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0' +
                '&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2' +
                '&STYLE=normal' +
                '&FORMAT=image/png' +
                '&TILEMATRIXSET=PM' +
                '&TILEMATRIX={z}' +
                '&TILEROW={y}' +
                '&TILECOL={x}',
            {
                attribution: '© IGN – Géoplateforme',
                maxZoom: 19,
            }
        )

        fondTopo.addTo(mapRef.current)

        return () => {
            pinsRef.current.forEach(removePin)
            pinsRef.current = []
            mapRef.current?.remove()
        }
    }, [])

    // Apart from the layers, so selecting a pin does not move the map.
    useEffect(() => {
        const map = mapRef.current
        if (map === null) return

        if (bounds === undefined) {
            map.setView(center, zoom)
        } else {
            map.fitBounds(bounds)
        }
    }, [bounds, center, zoom])

    useEffect(() => {
        const map = mapRef.current
        if (map === null || panTo === undefined) return

        map.panTo(panTo)
    }, [panTo])

    // Updated in place rather than rebuilt, so a hovered or focused pin keeps
    // its state when the markers change.
    useEffect(() => {
        const map = mapRef.current
        if (map === null) return

        const pins = pinsRef.current
        const wanted = markers ?? []

        pins.splice(wanted.length).forEach(removePin)

        wanted.forEach((data, index) => {
            const pin = pins[index] ?? createPin(map, data)
            pins[index] = pin
            pin.data = data
            pin.marker.setLatLng(data.position)
            renderPin(pin)
        })
    }, [markers])

    useEffect(() => {
        const map = mapRef.current
        if (map === null) return

        const layers = L.layerGroup().addTo(map)

        polygons?.forEach(({ latlngs, options }) => {
            L.polygon(latlngs, options).addTo(layers)
        })

        return () => {
            layers.remove()
        }
    }, [polygons])

    return <div ref={containerRef} className="map" />
}
