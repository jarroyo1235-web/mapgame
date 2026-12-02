import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as d3 from 'd3';
import type { Feature, GeoJsonProperties, Geometry } from 'geojson';
import {
  PROVINCES,
  PROVINCE_BY_ID,
  type IslandGroup,
  type ProvinceInfo,
  type ResultStatus,
} from '../data/provinces';
import { PixelCompass } from './PixelIcons';

export interface MapFeature extends Feature<Geometry, GeoJsonProperties> {
  _provinceId: string | null;
  _rawName: string;
}

export interface PhilippinePixelMapHandle {
  zoomToIsland: (camKey: 'all' | IslandGroup) => void;
  focusProvince: (provinceId: string) => void;
  zoomBy: (factor: number) => void;
  flashWrong: (provinceId: string) => void;
}

interface PhilippinePixelMapProps {
  features: MapFeature[];
  mode: 'quiz' | 'study';
  showDots: boolean;
  clickTarget: 'dot' | 'province' | 'none';
  activeProvinceIds: Set<string>;
  provinceResults: Map<string, { status: ResultStatus; points: number }>;
  dotResults: Map<string, { status: ResultStatus; points: number }>;
  revealedTarget: { provinceId: string; kind: 'province' | 'dot' } | null;
  targetPromptHighlight: { provinceId: string; kind: 'province' | 'dot' } | null;
  onDotClick: (provinceId: string, clientX: number, clientY: number) => void;
  onLandClick: (
    provinceId: string | null,
    rawName: string,
    clientX: number,
    clientY: number,
  ) => void;
}

interface TooltipData {
  visible: boolean;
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
      mode,
      showDots,
      clickTarget,
      activeProvinceIds,
      provinceResults,
      dotResults,
      revealedTarget,
      targetPromptHighlight,
      onDotClick,
      onLandClick,
    },
    ref,
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const svgRef = useRef<SVGSVGElement | null>(null);
    const tooltipElRef = useRef<HTMLDivElement | null>(null);

    const projectionRef = useRef<d3.GeoProjection | null>(null);
    const pathGenRef = useRef<d3.GeoPath<unknown, d3.GeoPermissibleObjects> | null>(null);
    const zoomRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);
    const gRootRef = useRef<d3.Selection<SVGGElement, unknown, null, undefined> | null>(null);
    const gMapRef = useRef<d3.Selection<SVGGElement, unknown, null, undefined> | null>(null);
    const gDotsRef = useRef<d3.Selection<SVGGElement, unknown, null, undefined> | null>(null);
    const gMarkerRef = useRef<d3.Selection<SVGGElement, unknown, null, undefined> | null>(null);
    const sizeRef = useRef<{ width: number; height: number }>({ width: 1200, height: 800 });

    const [tooltip, setTooltip] = useState<TooltipData>({
      visible: false,
      title: '',
      line1: '',
    });

    const latestRef = useRef({
      mode,
      clickTarget,
      provinceResults,
      dotResults,
      onDotClick,
      onLandClick,
    });
    latestRef.current = {
      mode,
      clickTarget,
      provinceResults,
      dotResults,
      onDotClick,
      onLandClick,
    };

    const positionTooltip = (clientX: number, clientY: number) => {
      const el = tooltipElRef.current;
      if (!el) return;
      const x = Math.min(window.innerWidth - 280, clientX + 14);
      const y = Math.min(window.innerHeight - 100, clientY + 14);
      el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    };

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
        .duration(320)
        .call(zoomBehavior.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
    };

    const focusProvince = (provinceId: string) => {
      const svgEl = svgRef.current;
      const zoomBehavior = zoomRef.current;
      const pathGen = pathGenRef.current;
      if (!svgEl || !zoomBehavior || !pathGen) return;

      const targetFeatures = features.filter((f) => f._provinceId === provinceId);
      if (!targetFeatures.length) return;

      const { width, height } = sizeRef.current;
      const fc = { type: 'FeatureCollection' as const, features: targetFeatures };
      const [[x0, y0], [x1, y1]] = pathGen.bounds(fc);
      const dx = Math.max(24, x1 - x0);
      const dy = Math.max(24, y1 - y0);
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const scale = Math.max(2.2, Math.min(6.5, 0.34 / Math.max(dx / width, dy / height)));
      const tx = width / 2 - scale * cx;
      const ty = (height + 70) / 2 - scale * cy;

      d3.select(svgEl)
        .transition()
        .duration(360)
        .call(zoomBehavior.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
    };

    useImperativeHandle(ref, () => ({
      zoomToIsland,
      focusProvince,
      zoomBy: (factor: number) => {
        if (!svgRef.current || !zoomRef.current) return;
        d3.select(svgRef.current)
          .transition()
          .duration(160)
          .call(zoomRef.current.scaleBy, factor);
      },
      flashWrong: (provinceId: string) => {
        if (gMapRef.current) {
          const provSel = gMapRef.current.selectAll<SVGPathElement, MapFeature>(
            `path.province[data-province="${CSS.escape(provinceId)}"]`,
          );
          provSel.classed('flash-wrong', true);
          setTimeout(() => provSel.classed('flash-wrong', false), 260);
        }
        if (gDotsRef.current) {
          const dotSel = gDotsRef.current.selectAll<SVGGElement, ProvinceInfo>(
            `g.capital-dot-group[data-province="${CSS.escape(provinceId)}"]`,
          );
          dotSel.classed('flash-wrong', true);
          setTimeout(() => dotSel.classed('flash-wrong', false), 260);
        }
      },
    }));

    // Build / rebuild SVG map and capital dots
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
        gRoot.style('--inv-k', '1').style('--dot-scale', '1');
        gRootRef.current = gRoot;

        // Subtle pixel-stepped graticule grid
        gRoot
          .append('path')
          .datum(d3.geoGraticule10())
          .attr('d', pathGenerator)
          .attr('fill', 'none')
          .attr('stroke', 'rgba(192, 203, 220, 0.08)')
          .attr('stroke-width', 1)
          .attr('stroke-dasharray', '4 4')
          .style('pointer-events', 'none');

        const gMap = gRoot.append('g').attr('class', 'provinces-layer');
        const gDots = gRoot.append('g').attr('class', 'dots-layer');
        const gMarkers = gRoot.append('g').attr('class', 'markers-layer');
        gMapRef.current = gMap;
        gDotsRef.current = gDots;
        gMarkerRef.current = gMarkers;

        // Render Province Polygons
        gMap
          .selectAll<SVGPathElement, MapFeature>('path.province')
          .data(features)
          .enter()
          .append('path')
          .attr('class', (d) => `province ${d._provinceId ? '' : 'is-neutral'}`)
          .attr('data-province', (d) => d._provinceId || '')
          .attr('d', (d) => pathGenerator(d) || '')
          .on('mouseenter', (event: MouseEvent, d) => {
            if (d._provinceId) {
              gMap
                .selectAll(`path.province[data-province="${CSS.escape(d._provinceId)}"]`)
                .classed('is-hovered', true);
            }

            if (!d._provinceId) {
              setTooltip({
                visible: true,
                title: d._rawName,
                line1: 'Not a province',
              });
              requestAnimationFrame(() => positionTooltip(event.clientX, event.clientY));
              return;
            }

            const prov = PROVINCE_BY_ID.get(d._provinceId);
            const {
              mode: curMode,
              provinceResults: curProvResults,
              dotResults: curDotResults,
            } = latestRef.current;
            if (prov && (curMode === 'study' || curProvResults.has(d._provinceId))) {
              const canShowCapital =
                curMode === 'study' || curDotResults.has(d._provinceId);
              setTooltip({
                visible: true,
                title: prov.id.toUpperCase(),
                line1: canShowCapital
                  ? `Capital: ${prov.capital}${prov.note ? ` (${prov.note})` : ''}`
                  : prov.region,
                line2: canShowCapital ? prov.region : undefined,
              });
              requestAnimationFrame(() => positionTooltip(event.clientX, event.clientY));
            }
          })
          .on('mousemove', (event: MouseEvent) => {
            positionTooltip(event.clientX, event.clientY);
          })
          .on('mouseleave', (_event, d) => {
            if (d._provinceId) {
              gMap
                .selectAll(`path.province[data-province="${CSS.escape(d._provinceId)}"]`)
                .classed('is-hovered', false);
            }
            setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
          })
          .on('click', (event: MouseEvent, d) => {
            if (event.defaultPrevented) return;
            latestRef.current.onLandClick(
              d._provinceId,
              d._rawName,
              event.clientX,
              event.clientY,
            );
          });

        // Render Capital City Dots at projected [lng, lat]
        const dotGroups = gDots
          .selectAll<SVGGElement, ProvinceInfo>('g.capital-dot-group')
          .data(PROVINCES, (p) => p.id)
          .enter()
          .append('g')
          .attr('class', 'capital-dot-group')
          .attr('data-province', (p) => p.id)
          .attr('transform', (p) => {
            const pt = projection([p.lng, p.lat]);
            return pt ? `translate(${pt[0]}, ${pt[1]})` : 'translate(-999,-999)';
          })
          .on('mouseenter', (event: MouseEvent, p) => {
            gMap
              .selectAll(`path.province[data-province="${CSS.escape(p.id)}"]`)
              .classed('is-hovered', true);
            gDots
              .selectAll(`g.capital-dot-group[data-province="${CSS.escape(p.id)}"]`)
              .classed('is-hovered', true);

            const {
              mode: curMode,
              provinceResults: curProvResults,
              dotResults: curDotResults,
            } = latestRef.current;
            if (curMode === 'study' || curDotResults.has(p.id)) {
              const canShowProvince =
                curMode === 'study' || curProvResults.has(p.id);
              setTooltip({
                visible: true,
                title: p.capital.toUpperCase(),
                line1: canShowProvince
                  ? `Province: ${p.id}${p.note ? ` (${p.note})` : ''}`
                  : p.region,
                line2: canShowProvince ? p.region : undefined,
              });
              requestAnimationFrame(() => positionTooltip(event.clientX, event.clientY));
            }
          })
          .on('mousemove', (event: MouseEvent) => {
            positionTooltip(event.clientX, event.clientY);
          })
          .on('mouseleave', (_event, p) => {
            gMap
              .selectAll(`path.province[data-province="${CSS.escape(p.id)}"]`)
              .classed('is-hovered', false);
            gDots
              .selectAll(`g.capital-dot-group[data-province="${CSS.escape(p.id)}"]`)
              .classed('is-hovered', false);
            setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
          })
          .on('click', (event: MouseEvent, p) => {
            if (event.defaultPrevented) return;
            event.stopPropagation();
            if (latestRef.current.clickTarget === 'province') {
              latestRef.current.onLandClick(
                p.id,
                p.id,
                event.clientX,
                event.clientY,
              );
            } else {
              latestRef.current.onDotClick(p.id, event.clientX, event.clientY);
            }
          });

        const dotScalers = dotGroups.append('g').attr('class', 'capital-dot-scaler');

        dotScalers
          .append('rect')
          .attr('x', -9)
          .attr('y', -9)
          .attr('width', 18)
          .attr('height', 18)
          .attr('fill', 'transparent');

        dotScalers
          .append('rect')
          .attr('x', -4)
          .attr('y', -4)
          .attr('width', 8)
          .attr('height', 8)
          .attr('fill', '#0f0e17');

        dotScalers
          .append('rect')
          .attr('class', 'capital-dot-core')
          .attr('x', -3)
          .attr('y', -3)
          .attr('width', 6)
          .attr('height', 6);

        dotScalers
          .append('rect')
          .attr('class', 'capital-dot-shine')
          .attr('x', -2)
          .attr('y', -2)
          .attr('width', 2)
          .attr('height', 2);

        const zoomBehavior = d3
          .zoom<SVGSVGElement, unknown>()
          .scaleExtent([1, 18])
          .clickDistance(6)
          .on('zoom', (event) => {
            const { k } = event.transform;
            gRoot.attr('transform', event.transform.toString());
            gRoot.style('--inv-k', String(1 / k));
            gRoot.style('--dot-scale', String(1 / Math.pow(k, 0.72)));
          });

        zoomRef.current = zoomBehavior;
        svg.call(zoomBehavior).on('dblclick.zoom', null);
      };

      buildMap();

      const handleResize = () => buildMap();
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }, [features]);

    // Sync province/dot state classes, dot visibility, target highlight, and reveal reticle
    useEffect(() => {
      const gMap = gMapRef.current;
      const gDots = gDotsRef.current;
      const gMarkers = gMarkerRef.current;
      const projection = projectionRef.current;
      if (!gMap || !gDots || !gMarkers || !projection) return;

      gMap
        .selectAll<SVGPathElement, MapFeature>('path.province')
        .classed('status-try1', (d) => Boolean(d._provinceId && provinceResults.get(d._provinceId)?.status === 'try1'))
        .classed('status-try2', (d) => Boolean(d._provinceId && provinceResults.get(d._provinceId)?.status === 'try2'))
        .classed('status-try3', (d) => Boolean(d._provinceId && provinceResults.get(d._provinceId)?.status === 'try3'))
        .classed('status-missed', (d) => Boolean(d._provinceId && provinceResults.get(d._provinceId)?.status === 'missed'))
        .classed(
          'is-revealed',
          (d) =>
            Boolean(
              d._provinceId &&
                revealedTarget?.kind === 'province' &&
                revealedTarget.provinceId === d._provinceId,
            ),
        )
        .classed(
          'is-target-prompt',
          (d) =>
            Boolean(
              d._provinceId &&
                targetPromptHighlight?.kind === 'province' &&
                targetPromptHighlight.provinceId === d._provinceId,
            ),
        )
        .classed('is-inactive', (d) => Boolean(d._provinceId && !activeProvinceIds.has(d._provinceId)));

      gDots.style('display', showDots ? 'inline' : 'none');

      gDots
        .selectAll<SVGGElement, ProvinceInfo>('g.capital-dot-group')
        .classed('status-try1', (p) => dotResults.get(p.id)?.status === 'try1')
        .classed('status-try2', (p) => dotResults.get(p.id)?.status === 'try2')
        .classed('status-try3', (p) => dotResults.get(p.id)?.status === 'try3')
        .classed('status-missed', (p) => dotResults.get(p.id)?.status === 'missed')
        .classed(
          'is-revealed',
          (p) =>
            revealedTarget?.kind === 'dot' &&
            revealedTarget.provinceId === p.id,
        )
        .classed(
          'is-target-prompt',
          (p) =>
            targetPromptHighlight?.kind === 'dot' &&
            targetPromptHighlight.provinceId === p.id,
        )
        .classed('is-inactive', (p) => !activeProvinceIds.has(p.id));

      gMarkers.selectAll('*').remove();

      const reticleProvinceId =
        (revealedTarget?.kind === 'dot' ? revealedTarget.provinceId : null) ??
        (targetPromptHighlight?.kind === 'dot' ? targetPromptHighlight.provinceId : null);

      if (reticleProvinceId) {
        const prov = PROVINCE_BY_ID.get(reticleProvinceId);
        const pt = prov ? projection([prov.lng, prov.lat]) : null;
        if (pt) {
          const wrap = gMarkers
            .append('g')
            .attr('transform', `translate(${pt[0]}, ${pt[1]})`)
            .style('pointer-events', 'none');

          const reticle = wrap.append('g').attr('class', 'reveal-reticle');

          reticle
            .append('rect')
            .attr('x', -11)
            .attr('y', -11)
            .attr('width', 22)
            .attr('height', 22)
            .attr('fill', 'none')
            .attr('stroke', revealedTarget ? '#ffffff' : '#73eff7')
            .attr('stroke-width', 2);

          reticle
            .append('rect')
            .attr('x', -13)
            .attr('y', -13)
            .attr('width', 26)
            .attr('height', 26)
            .attr('fill', 'none')
            .attr('stroke', '#0f0e17')
            .attr('stroke-width', 1.5);
        }
      }
    }, [
      features,
      mode,
      showDots,
      activeProvinceIds,
      provinceResults,
      dotResults,
      revealedTarget,
      targetPromptHighlight,
    ]);

    return (
      <div
        ref={containerRef}
        id="map-container"
        className="relative flex-1 w-full h-full overflow-hidden cursor-crosshair active:cursor-grabbing"
      >
        <svg
          ref={svgRef}
          id="ph-map"
          aria-label="Interactive pixel map of Philippine provinces and capitals"
        />

        {/* Pixel Compass Rose */}
        <div className="absolute right-5 top-20 hidden md:flex flex-col items-center gap-1 pointer-events-none opacity-80">
          <span className="font-pixel-display text-[9px] text-[#ffcd75]">N</span>
          <PixelCompass />
        </div>

        {/* Hover Tooltip (positioned via DOM transform for 0 re-renders) */}
        <div
          ref={tooltipElRef}
          className="px-box fixed top-0 left-0 pointer-events-none px-3 py-2 z-40 max-w-[270px]"
          style={{
            display: tooltip.visible ? 'block' : 'none',
            willChange: 'transform',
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
      </div>
    );
  },
);

PhilippinePixelMap.displayName = 'PhilippinePixelMap';
