import './MapLegend.css'
import markerIconUrl from 'leaflet/dist/images/marker-icon.png'

export type MapLegendZone = {
    label: string
    /** A CSS colour, for the outline; the fill shows it at `fillOpacity`. */
    color: string
    fillOpacity: number
    /** Of the outline, in pixels: Leaflet's 3 by default. */
    weight?: number
    /** Its fill striped in `color`, as an area drawn hatched. */
    hatched?: boolean
}

/** Areas shaded lighter to darker as a quantity grows. */
export type MapLegendScale = {
    label: string
    color: string
    /** At the low end, then the high end. */
    fillOpacities: readonly [number, number]
    /** The quantities at either end, such as « 0 t » and « 1 200 t ». */
    ends: readonly [string, string]
}

export type MapLegendProps = {
    /** What a pin stands for. */
    pinLabel: string
    /** What the areas' shade stands for: shown before the zones. */
    scale?: MapLegendScale
    /** What each kind of area stands for. */
    zones?: readonly MapLegendZone[]
}

const tint = (color: string, fillOpacity: number) =>
    `color-mix(in srgb, ${color} ${fillOpacity * 100}%, transparent)`

/** Meant for the map's bottom left: Leaflet keeps its zoom top left and its
 * attribution bottom right. */
export default function MapLegend({
    pinLabel,
    scale,
    zones = [],
}: MapLegendProps) {
    return (
        <ul className="shared-map-legend" aria-label="Légende">
            <li className="shared-map-legend__item">
                <img
                    className="shared-map-legend__pin"
                    src={markerIconUrl}
                    alt=""
                />
                {pinLabel}
            </li>
            {scale !== undefined && (
                <li className="shared-map-legend__item shared-map-legend__scale">
                    {scale.label}
                    <span className="fr-sr-only"> : du plus clair, </span>
                    <span className="shared-map-legend__scale-bar">
                        <span>{scale.ends[0]}</span>
                        <span className="fr-sr-only">, au plus foncé, </span>
                        <span
                            className="shared-map-legend__gradient"
                            style={{
                                borderColor: scale.color,
                                backgroundImage: `linear-gradient(to right, ${tint(scale.color, scale.fillOpacities[0])}, ${tint(scale.color, scale.fillOpacities[1])})`,
                            }}
                        />
                        <span>{scale.ends[1]}</span>
                    </span>
                </li>
            )}
            {zones.map(({ label, color, fillOpacity, weight = 3, hatched }) => (
                <li key={label} className="shared-map-legend__item">
                    <span
                        className="shared-map-legend__zone"
                        style={{
                            borderColor: color,
                            borderWidth: `${weight}px`,
                            backgroundColor: tint(color, fillOpacity),
                            backgroundImage: hatched
                                ? `repeating-linear-gradient(135deg, ${color} 0 1.5px, transparent 1.5px 5px)`
                                : undefined,
                        }}
                    />
                    {label}
                </li>
            ))}
        </ul>
    )
}
