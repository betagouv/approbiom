import { useEffect, useId, useRef, type RefObject } from 'react'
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
import { prefersReducedMotion } from '@shared/react/reduced-motion'

export type MapMarkerLabel = {
    /** One bold line each. */
    titles: readonly string[]
    subtitle?: string
}

export type MapMarker = {
    position: LatLngExpression
    /** The pin's text alternative, read out by screen readers. */
    alt?: string
    /** Given with `onClick`, a toggle button in this state. */
    pressed?: boolean
    /** Enlarged as if hovered, label hidden: what it stands for is hovered
     * elsewhere, a table row say. */
    enlarged?: boolean
    /** A CSS colour, which also lifts the pin above the others; Leaflet's
     * blue pin without it. */
    color?: string
    /** Shown above the pin while it is hovered or focused. */
    label?: MapMarkerLabel
    /** Also on Enter and Space: the pin is a button. */
    onClick?: () => void
    /** Each time the pin starts or stops being hovered or focused, label shown. */
    onHighlightChange?: (highlighted: boolean) => void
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
    /** With `bounds`: zoomed in no closer, however small they are. */
    maxZoom?: number
    /** Centres on `center`, as close as shows `around` too, yet no closer than
     * a département, each time a new value comes. */
    focusOn?: Readonly<{
        center: LatLngExpression
        around: readonly LatLngExpression[]
    }>
    /** What lies over the map, such as a legend: a pin that takes the focus
     * is moved out from under it (WCAG 2.4.11). */
    keepPinsClearOf?: RefObject<HTMLElement | null>
}

const DEFAULT_ZOOM = 13

/** One département: a lone commune is not shown street by street. */
const FOCUS_MAX_ZOOM = 9

/** Around the frame, in pixels. */
const FOCUS_PADDING = 24

/** Leaflet's container takes the focus, for its arrow and +/− keys (RGAA 7.1). */
const MAP_LABEL = 'Carte'
const MAP_KEYS = 'Flèches pour se déplacer, + et − pour zoomer.'

/** Leaflet's own default. */
const DEFAULT_ALT = 'Marker'

/** Above the pins around, which Leaflet stacks by latitude. */
const COLORED_Z_INDEX_OFFSET = 1000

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

// Leaflet's pin, redrawn: its PNG comes in blue only. A dark dot at its
// heart tells it from the blue one without its hue (WCAG 1.4.1).
function pinSvg(color: string): string {
    const svg =
        '<svg xmlns="http://www.w3.org/2000/svg" width="25" height="41" viewBox="0 0 25 41">' +
        `<path d="M12.5 1C6.1 1 1 6.1 1 12.5 1 21.4 12.5 40 12.5 40S24 21.4 24 12.5C24 6.1 18.9 1 12.5 1z" fill="${color}" stroke="#fff" stroke-opacity=".6"/>` +
        '<circle cx="12.5" cy="12.5" r="5.5" fill="#fff"/>' +
        '<circle cx="12.5" cy="12.5" r="3" fill="#161616"/>' +
        '</svg>'
    return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

const coloredIcons = new globalThis.Map<
    string,
    { normal: L.Icon; enlarged: L.Icon }
>()

function getIcons(color: string | undefined): {
    normal: L.Icon
    enlarged: L.Icon
} {
    if (color === undefined)
        return { normal: markerIcon, enlarged: enlargedMarkerIcon }

    const cached = coloredIcons.get(color)
    if (cached !== undefined) return cached

    const url = pinSvg(color)
    const icons = {
        normal: L.icon({
            ...markerIcon.options,
            iconUrl: url,
            iconRetinaUrl: url,
        }),
        enlarged: L.icon({
            ...enlargedMarkerIcon.options,
            iconUrl: url,
            iconRetinaUrl: url,
        }),
    }
    coloredIcons.set(color, icons)
    return icons
}

type Pin = {
    marker: L.Marker
    data: MapMarker
    hovered: boolean
    focused: boolean
    /** By Escape, until the pointer or the focus comes back. */
    dismissed: boolean
    /** As last told to `onHighlightChange`. */
    highlighted: boolean
    /** Between a press and its release: the focus it gives is no keyboard
     * focus, and would outlast the hover. */
    pressing: boolean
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
    // A pin with nothing to show nor do stays as it is, as in Ressource.
    const highlighted =
        (pin.hovered || pin.focused) &&
        !pin.dismissed &&
        (data.label !== undefined || data.onClick !== undefined)

    if (highlighted !== pin.highlighted) {
        pin.highlighted = highlighted
        data.onHighlightChange?.(highlighted)
    }

    // Leaflet keeps the same <img>, so a focused pin stays focused, but sets
    // its `alt` only when creating it.
    const icons = getIcons(data.color)
    marker.setIcon(
        highlighted || data.enlarged === true ? icons.enlarged : icons.normal
    )
    marker.setZIndexOffset(
        data.color === undefined ? 0 : COLORED_Z_INDEX_OFFSET
    )

    const element = marker.getElement()
    element?.setAttribute('alt', data.alt ?? DEFAULT_ALT)
    if (data.onClick === undefined || data.pressed === undefined) {
        element?.removeAttribute('aria-pressed')
    } else {
        element?.setAttribute('aria-pressed', String(data.pressed))
    }

    // WCAG 1.4.13: Escape dismisses it wherever the focus is. Captured, so it
    // runs before the page's own Escape handlers, which it tells it is spent.
    if (highlighted) {
        document.addEventListener('keydown', pin.onEscape, true)
    } else {
        document.removeEventListener('keydown', pin.onEscape, true)
    }

    if (!highlighted || data.label === undefined) {
        marker.closeTooltip()
        return
    }

    marker.setTooltipContent(renderLabel(data.label))
    marker.openTooltip()
    // Its tooltip pane is apart from the pins: above the labels around too.
    marker.getTooltip()?.bringToFront()
}

function removePin(pin: Pin) {
    if (pin.highlighted) pin.data.onHighlightChange?.(false)
    clearTimeout(pin.leaveTimer)
    document.removeEventListener('keydown', pin.onEscape, true)
    pin.marker.remove()
}

/** Between a pin brought into view and the edge, or what covers the map. */
const REVEAL_MARGIN = 8

/** In place of Leaflet's own pan on focus, which knows nothing of what lies
 * over the map, nor of reduced motion: one pan that brings the pin in, then
 * up out from under what covers it. */
function revealPin(map: L.Map, pin: HTMLElement, covering: HTMLElement | null) {
    const frame = map.getContainer().getBoundingClientRect()
    const box = pin.getBoundingClientRect()

    let dx = 0
    if (box.left < frame.left) dx = box.left - frame.left - REVEAL_MARGIN
    else if (box.right > frame.right)
        dx = box.right - frame.right + REVEAL_MARGIN
    let dy = 0
    if (box.top < frame.top) dy = box.top - frame.top - REVEAL_MARGIN
    else if (box.bottom > frame.bottom)
        dy = box.bottom - frame.bottom + REVEAL_MARGIN

    const cover = covering?.getBoundingClientRect()
    if (
        cover !== undefined &&
        box.left - dx < cover.right &&
        box.right - dx > cover.left &&
        box.top - dy < cover.bottom &&
        box.bottom - dy > cover.top
    ) {
        dy = box.bottom - cover.top + REVEAL_MARGIN
    }

    if (dx !== 0 || dy !== 0)
        map.panBy([dx, dy], { animate: !prefersReducedMotion() })
}

function createPin(
    map: L.Map,
    data: MapMarker,
    getCovering: () => HTMLElement | null
): Pin {
    const marker = L.marker(data.position, {
        icon: markerIcon,
        autoPanOnFocus: false,
        riseOnHover: true,
        // Above the coloured pins too.
        riseOffset: 2 * COLORED_Z_INDEX_OFFSET,
    })
    const pin: Pin = {
        marker,
        data,
        hovered: false,
        focused: false,
        dismissed: false,
        highlighted: false,
        pressing: false,
        onEscape: (event) => {
            if (event.key !== 'Escape') return
            if (pin.data.label !== undefined) event.preventDefault()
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
    element?.addEventListener('mousedown', () => {
        pin.pressing = true
    })
    element?.addEventListener('mouseup', () => {
        pin.pressing = false
    })
    element?.addEventListener('focus', () => {
        if (pin.pressing) return
        pin.focused = true
        pin.dismissed = false
        renderPin(pin)
        revealPin(map, element, getCovering())
    })
    element?.addEventListener('blur', () => {
        // A press released off the pin, dragging the map, sends no mouseup.
        pin.pressing = false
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
    maxZoom,
    focusOn,
    keepPinsClearOf,
}: MapProps) {
    const keysId = useId()
    const containerRef = useRef<HTMLDivElement | null>(null)
    const mapRef = useRef<L.Map | null>(null)
    const pinsRef = useRef<Pin[]>([])
    // Read when a pin takes the focus, by pins made before it came.
    const coveringRef = useRef(keepPinsClearOf)
    useEffect(() => {
        coveringRef.current = keepPinsClearOf
    }, [keepPinsClearOf])

    useEffect(() => {
        const defaultCenter: LatLngExpression = [51.505, -0.09]
        const container = containerRef.current
        if (container === null) return

        const animate = !prefersReducedMotion()
        mapRef.current = L.map(container, {
            zoomControl: false,
            zoomAnimation: animate,
            fadeAnimation: animate,
            markerZoomAnimation: animate,
            inertia: animate,
        }).setView(defaultCenter, DEFAULT_ZOOM)
        L.control
            .zoom({ zoomInTitle: 'Zoomer', zoomOutTitle: 'Dézoomer' })
            .addTo(mapRef.current)
        // Its areas: what they show is for the page to say in text.
        mapRef.current
            .getPanes()
            .overlayPane.setAttribute('aria-hidden', 'true')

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

        // Leaflet measures its container once: a container resized by the
        // page, not the window, leaves the new part without tiles.
        const map = mapRef.current
        const resizing =
            typeof ResizeObserver === 'undefined'
                ? undefined
                : new ResizeObserver(() => map.invalidateSize())
        resizing?.observe(container)

        return () => {
            resizing?.disconnect()
            pinsRef.current.forEach(removePin)
            pinsRef.current = []
            mapRef.current?.remove()
        }
    }, [])

    // Apart from the layers, so selecting a pin does not move the map. A focus
    // holds the view: framing all would undo it, or race its animation.
    useEffect(() => {
        const map = mapRef.current
        if (map === null || focusOn !== undefined) return

        if (bounds === undefined) {
            map.setView(center, zoom)
        } else {
            map.fitBounds(bounds, { maxZoom })
        }
    }, [bounds, maxZoom, center, zoom, focusOn])

    useEffect(() => {
        const map = mapRef.current
        if (map === null || focusOn === undefined) return

        // Each point and its mirror through the centre, in the map's own
        // projection: the frame that holds them all is centred on it.
        const center = map.project(focusOn.center, 0)
        const frame = L.latLngBounds([focusOn.center])
        focusOn.around.forEach((latlng) => {
            const point = map.project(latlng, 0)
            frame.extend(map.unproject(point, 0))
            frame.extend(map.unproject(center.multiplyBy(2).subtract(point), 0))
        })
        const zoom = Math.min(
            map.getBoundsZoom(
                frame,
                false,
                L.point(2 * FOCUS_PADDING, 2 * FOCUS_PADDING)
            ),
            FOCUS_MAX_ZOOM
        )

        map.setView(focusOn.center, zoom, { animate: !prefersReducedMotion() })
    }, [focusOn])

    // Updated in place rather than rebuilt, so a hovered or focused pin keeps
    // its state when the markers change.
    useEffect(() => {
        const map = mapRef.current
        if (map === null) return

        const pins = pinsRef.current
        const wanted = markers ?? []

        pins.splice(wanted.length).forEach(removePin)

        wanted.forEach((data, index) => {
            const pin =
                pins[index] ??
                createPin(map, data, () => coveringRef.current?.current ?? null)
            pins[index] = pin
            // Now another place's pin: its highlight passes from the old
            // place to the new one, or the old one would stay highlighted.
            if (
                pin.highlighted &&
                !L.latLng(data.position).equals(pin.marker.getLatLng())
            ) {
                pin.data.onHighlightChange?.(false)
                data.onHighlightChange?.(true)
            }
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
            // Nothing to click on: no pointer cursor, no click caught.
            L.polygon(latlngs, { ...options, interactive: false }).addTo(layers)
        })

        return () => {
            layers.remove()
        }
    }, [polygons])

    return (
        <>
            <div
                ref={containerRef}
                className="map"
                role="region"
                aria-label={MAP_LABEL}
                aria-describedby={keysId}
            />
            <span id={keysId} hidden>
                {MAP_KEYS}
            </span>
        </>
    )
}
