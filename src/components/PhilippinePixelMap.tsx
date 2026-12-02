import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as d3 from 'd3';
import type { Feature, GeoJsonProperties, Geometry } from 'geojson';
import {
  PROVINCE_BY_ID,
  type IslandGroup,
  type ResultStatus,
} from '../data/provinces';
import { PixelCompass } from './PixelIcons';

export interface MapFeature extends Feature<Geometry, GeoJsonProperties> {
  _provinceId: string | null;
  _rawName: string;
}

export interface PhilippinePixelMapHandle {
  zoomToIsland: (camKey: 'all' | IslandGroup) => void;
  zoomBy: (factor: number) => void;
  flashWrong: (provinceId: string) => void;
}

interface PhilippinePixelMapProps {
  features: MapFeature[];
  provinceFeatures: Map<string, MapFeature[]>;
  mode: 'quiz' | 'study';
  activeProvinceIds: Set<string>;
  results: Map<string, { status: ResultStatus; points: number }>;
  revealedProvinceId: string | null;
  onFeatureClick: (
    provinceId: string | null,
    rawName: string,
    clientX: number,
    clientY: number,
  ) => void;
}

interface TooltipState {
  visible: boolean;
  x: number;
  y: number;
  title: string;
  line1: string;
  line2?: string;
}

export const PhilippinePixelMap = React.forwardRef<
  PhilippinePixelMapHandle,
  PhilippinePixelMapProps
>(
  (
    {
      features,
      provinceFeatures,
      mode,
      activeProvinceIds,
      results,
      revealedProvinceId,
      onFeatureClick,
    },
    ref,
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const svgRef = useRef<SVGSVGElement | null>(null);

    const projectionRef = useRef<d3.GeoProjection | null>(null);
    const pathGenRef = useRef<d3.GeoPath<unknown, d3.GeoPermissibleObjects> | null>(null);
    const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
    const gMapRef = useRef<d3.Selection<SVGGElement, unknown, null, undefined> | null>(null);
    const gMarkerRef = useRef<d3.Selection<SVGGElement, unknown, null, undefined> | null>(null);
    const sizeRef = useRef<{ width: number; height: number }>({ width: 1200, height: 800 });

    const [tooltip, setTooltip] = useState<TooltipState>({
      visible: false,
      x: 0,
      y: 0,
      title: '',
      line1: '',
    });

    // Keep fresh callbacks/state in refs for D3 event handlers
    const latestRef = useRef({
      mode,
      results,
      onFeatureClick,
    });
    latestRef.current = { mode, results, onFeatureClick };

    const zoomToIsland = (camKey: 'all' | IslandGroup) => {
      const svgEl = svgRef.current;
      const zoomBehavior = zoomRef.current;
      const pathGen = pathGenRef.current;
      if (!svgEl || !zoomBehavior || !pathGen || !features.length) return;

      let targetFeatures = features;
      if (camKey !== 'all') {
        targetFeatures = features.filter((f) => {
          const p = f._provinceId ? PROVINCE_BY_ID.get(f._provinceId) : undefined;
          return p?.island === camKey;
        });
      }
      if (!targetFeatures.length) return;

      const { width, height } = sizeRef.current;
      const fc = { type: 'FeatureCollection' as const, features: targetFeatures };
      const [[x0, y0], [x1, y1]] = pathGen.bounds(fc);
      const dx = x1 - x0;
      const dy = y1 - y0;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const padFactor = camKey === 'all' ? 0.88 : 0.74;
      const scale = Math.max(
        1,
        Math.min(12, padFactor / Math.max(dx / width, dy / height)),
      );
      const tx = width / 2 - scale * cx;
      const ty = (height + 42) / 2 - scale * cy;

      d3.select(svgEl)
        .transition()
        .duration(380)
        .call(zoomBehavior.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
    };

    useImperativeHandle(ref, () => ({
      zoomToIsland,
      zoomBy: (factor: number) => {
        if (!svgRef.current || !zoomRef.current) return;
        d3.select(svgRef.current)
          .transition()
          .duration(180)
          .call(zoomRef.current.scaleBy, factor);
      },
      flashWrong: (provinceId: string) => {
        if (!gMapRef.current) return;
        const sel = gMapRef.current.selectAll<SVGPathElement, MapFeature>(
          `path.province[data-province="${CSS.escape(provinceId)}"]`,
        );
        sel.classed('flash-wrong', true);
        setTimeout(() => sel.classed('flash-wrong', false), 280);
      },
    }));

    // Build / rebuild SVG map when features load or container resizes
    useEffect(() => {
      if (!features.length || !containerRef.current || !svgRef.current) return;

      const buildMap = () => {
        const container = containerRef.current;
        const svgEl = svgRef.current;
        if (!container || !svgEl) return;

        const width = container.clientWidth || 1200;
        const height = container.clientHeight || 800;
        sizeRef.current = { width, height };

        const svg = d3.select(svgEl);
        svg.selectAll('*').remove();
        svg.attr('viewBox', `0 0 ${width} ${height}`);

        // Pixel Ocean Tile Pattern
        const defs = svg.append('defs');
        const pat = defs
          .append('pattern')
          .attr('id', 'px-ocean-pattern')
          .attr('width', 32)
          .attr('height', 32)
          .attr('patternUnits', 'userSpaceOnUse');

        pat.append('rect').attr('width', 32).attr('height', 32).attr('fill', '#1b3b6f');
        pat.append('rect').attr('x', 4).attr('y', 6).attr('width', 8).attr('height', 2).attr('fill', '#274e8e');
        pat.append('rect').attr('x', 18).attr('y', 20).attr('width', 10).attr('height', 2).attr('fill', '#274e8e');
        pat.append('rect').attr('x', 2).attr('y', 26).attr('width', 4).attr('height', 2).attr('fill', '#142c54');
        pat.append('rect').attr('x', 24).attr('y', 10).attr('width', 2).attr('height', 2).attr('fill', '#142c54');

        svg
          .append('rect')
          .attr('width', width)
          .attr('height', height)
          .attr('fill', 'url(#px-ocean-pattern)')
          .style('pointer-events', 'none');

        const fc = { type: 'FeatureCollection' as const, features };
        const projection = d3
          .geoMercator()
          .fitExtent(
            [
              [36, 98],
              [width - 36, height - 34],
            ],
            fc,
          );
        const pathGenerator = d3.geoPath().projection(projection);

        projectionRef.current = projection;
        pathGenRef.current = pathGenerator;

        const gRoot = svg.append('g').attr('class', 'zoom-layer');

        // Subtle pixel-stepped graticule grid
        gRoot
          .append('path')
          .datum(d3.geoGraticule10())
          .attr('d', pathGenerator)
          .attr('fill', 'none')
          .attr('stroke', 'rgba(192, 203, 220, 0.08)')
          .attr('stroke-width', 1)
          .attr('stroke-dasharray', '4 4')
          .attr('vector-effect', 'non-scaling-stroke')
          .style('pointer-events', 'none');

        const gMap = gRoot.append('g').attr('class', 'provinces-layer');
        const gMarkers = gRoot.append('g').attr('class', 'markers-layer');
        gMapRef.current = gMap;
        gMarkerRef.current = gMarkers;

        gMap
          .selectAll<SVGPathElement, MapFeature>('path.province')
          .data(features)
          .enter()
          .append('path')
          .attr('class', (d) => `province ${d._provinceId ? '' : 'is-neutral'}`)
          .attr('data-province', (d) => d._provinceId || '')
          .attr('d', (d) => pathGenerator(d) || '')
          .on('mouseenter', (_event, d) => {
            if (d._provinceId) {
              gMap
                .selectAll(`path.province[data-province="${CSS.escape(d._provinceId)}"]`)
                .classed('is-hovered', true);
            }

            if (!d._provinceId) {
              setTooltip({
                visible: true,
                x: _event.clientX,
                y: _event.clientY,
                title: d._rawName,
                line1: 'Not a province',
              });
              return;
            }

            const prov = PROVINCE_BY_ID.get(d._provinceId);
            const { mode: curMode, results: curResults } = latestRef.current;
            if (prov && (curMode === 'study' || curResults.has(d._provinceId))) {
              setTooltip({
                visible: true,
                x: _event.clientX,
                y: _event.clientY,
                title: prov.id.toUpperCase(),
                line1: `Capital: ${prov.capital}${prov.note ? ` (${prov.note})` : ''}`,
                line2: prov.region,
              });
            }
          })
          .on('mousemove', (event) => {
            setTooltip((prev) =>
              prev.visible
                ? { ...prev, x: event.clientX, y: event.clientY }
                : prev,
            );
          })
          .on('mouseleave', (_event, d) => {
            if (d._provinceId) {
              gMap
                .selectAll(`path.province[data-province="${CSS.escape(d._provinceId)}"]`)
                .classed('is-hovered', false);
            }
            setTooltip((prev) => ({ ...prev, visible: false }));
          })
          .on('click', (event: MouseEvent, d) => {
            if (event.defaultPrevented) return;
            latestRef.current.onFeatureClick(
              d._provinceId,
              d._rawName,
              event.clientX,
              event.clientY,
            );
          });

        const zoomBehavior = d3
          .zoom<SVGSVGElement, unknown>()
          .scaleExtent([1, 18])
          .on('zoom', (event) => {
            gRoot.attr('transform', event.transform.toString());
          });

        zoomRef.current = zoomBehavior;
        svg.call(zoomBehavior).on('dblclick.zoom', null);
      };

      buildMap();

      const handleResize = () => {
        buildMap();
      };
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }, [features]);

    // Sync province classes (answered statuses, inactive scope, and blinking reveal flag)
    useEffect(() => {
      const gMap = gMapRef.current;
      const gMarkers = gMarkerRef.current;
      const pathGen = pathGenRef.current;
      if (!gMap || !gMarkers || !pathGen) return;

      gMap
        .selectAll<SVGPathElement, MapFeature>('path.province')
        .classed('status-try1', (d) => Boolean(d._provinceId && results.get(d._provinceId)?.status === 'try1'))
        .classed('status-try2', (d) => Boolean(d._provinceId && results.get(d._provinceId)?.status === 'try2'))
        .classed('status-try3', (d) => Boolean(d._provinceId && results.get(d._provinceId)?.status === 'try3'))
        .classed('status-missed', (d) => Boolean(d._provinceId && results.get(d._provinceId)?.status === 'missed'))
        .classed('is-revealed', (d) => Boolean(d._provinceId && d._provinceId === revealedProvinceId))
        .classed('is-inactive', (d) => Boolean(d._provinceId && mode === 'quiz' && !activeProvinceIds.has(d._provinceId)));

      gMarkers.selectAll('*').remove();
      if (revealedProvinceId) {
        const feats = provinceFeatures.get(revealedProvinceId) || [];
        if (feats.length) {
          let best = feats[0];
          let maxArea = 0;
          for (const f of feats) {
            const area = pathGen.area(f);
            if (area > maxArea) {
              maxArea = area;
              best = f;
            }
          }
          const [cx, cy] = pathGen.centroid(best);
          if (!Number.isNaN(cx) && !Number.isNaN(cy)) {
            const g = gMarkers
              .append('g')
              .attr('transform', `translate(${cx}, ${cy})`)
              .style('pointer-events', 'none');

            g.append('rect')
              .attr('x', -11)
              .attr('y', -11)
              .attr('width', 22)
              .attr('height', 22)
              .attr('fill', 'none')
              .attr('stroke', '#ffffff')
              .attr('stroke-width', 2)
              .attr('vector-effect', 'non-scaling-stroke');

            g.append('rect')
              .attr('x', -3)
              .attr('y', -3)
              .attr('width', 6)
              .attr('height', 6)
              .attr('fill', '#ffcd75')
              .attr('stroke', '#0f0e17')
              .attr('stroke-width', 1.5)
              .attr('vector-effect', 'non-scaling-stroke');
          }
        }
      }
    }, [features, provinceFeatures, mode, activeProvinceIds, results, revealedProvinceId]);

    return (
      <div
        ref={containerRef}
        id="map-container"
        className="relative flex-1 w-full h-full overflow-hidden cursor-crosshair active:cursor-grabbing"
      >
        <svg ref={svgRef} id="ph-map" aria-label="Interactive pixel map of Philippine provinces" />

        {/* Pixel Compass Rose */}
        <div className="absolute left-4 top-28 hidden lg:flex flex-col items-center gap-1 pointer-events-none opacity-80">
          <span className="font-pixel-display text-[9px] text-[#ffcd75]">N</span>
          <PixelCompass />
        </div>

        {/* Hover Tooltip */}
        {tooltip.visible && (
          <div
            className="px-box fixed pointer-events-none px-3 py-2 z-40 max-w-[270px]"
            style={{
              left: `${Math.min(window.innerWidth - 280, tooltip.x + 14)}px`,
              top: `${Math.min(window.innerHeight - 100, tooltip.y + 14)}px`,
            }}
          >
            <div className="font-pixel-display text-[10px] text-[#ffcd75] mb-1">
              {tooltip.title}
            </div>
            <div className="text-[19px] leading-tight text-[#f4f4f4]">{tooltip.line1}</div>
            {tooltip.line2 && (
              <div className="text-[17px] leading-tight text-[#94a3b8]">{tooltip.line2}</div>
            )}
          </div>
        )}
      </div>
    );
  },
);

PhilippinePixelMap.displayName = 'PhilippinePixelMap';
