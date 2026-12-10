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
  _island: IslandGroup | null;
}

export interface MapDotItem {
  id: string;
  title: string;
  line1: string;
  line2?: string;
  lng: number;
  lat: number;
}

export interface PhilippinePixelMapHandle {
  zoomToIsland: (camKey: 'all' | IslandGroup) => void;
  focusProvince: (provinceId: string) => void;
  focusPoint: (lng: number, lat: number, targetScale?: number) => void;
  zoomBy: (factor: number) => void;
  flashWrong: (provinceId: string) => void;
}

interface PhilippinePixelMapProps {
  features: MapFeature[];
  dots: MapDotItem[];
  mode: 'quiz' | 'study';
  showDots: boolean;
  hoverLinkProvince?: boolean;
  clickTarget: 'dot' | 'province' | 'none';
  activeIsland?: 'all' | IslandGroup;
  activeProvinceIds: Set<string>;
  activeDotIds?: Set<string>;
  provinceResults: Map<string, { status: ResultStatus; points: number }>;
  dotResults: Map<string, { status: ResultStatus; points: number }>;
  revealedTarget: { provinceId: string; kind: 'province' | 'dot' } | null;
  targetPromptHighlight: { provinceId: string; kind: 'province' | 'dot' } | null;
  onDotClick: (id: string, clientX: number, clientY: number) => void;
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
      dots,
      mode,
      showDots,
      hoverLinkProvince = true,
      clickTarget,
      activeIsland = 'all',
      activeProvinceIds,
      activeDotIds,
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
    const pendingZoomRef = useRef<{ targetK: number; expiresAt: number } | null>(null);
    const lastDotScaleRef = useRef<number>(1);
    const [buildVersion, setBuildVersion] = useState(0);

    const [tooltip, setTooltip] = useState<TooltipData>({
      visible: false,
      title: '',
      line1: '',
    });

    const latestRef = useRef({
      mode,
      clickTarget,
      hoverLinkProvince,
      provinceResults,
      dotResults,
      onDotClick,
      onLandClick,
    });
    latestRef.current = {
      mode,
      clickTarget,
      hoverLinkProvince,
      provinceResults,
      dotResults,
      onDotClick,
      onLandClick,
    };

    const canHover = () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover)').matches;

    const getVisibleFrame = (width: number, height: number) => {
      if (width >= 768) {
        return {
          isMobile: false,
          top: 70,
          bottom: height,
          centerY: (height + 70) / 2,
          pointCenterY: height / 2,
        };
      }
      const vvHeight = window.visualViewport?.height ?? height;
      const top = 210;
      const bottom = Math.max(top + 120, Math.min(height, vvHeight) - 16);
      const centerY = top + (bottom - top) / 2;
      return {
        isMobile: true,
        top,
        bottom,
        centerY,
        pointCenterY: centerY,
      };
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

      const { width, height } = sizeRef.current;
      const frame = getVisibleFrame(width, height);
      pendingZoomRef.current = null;

      if (frame.isMobile && camKey === 'all') {
        d3.select(svgEl)
          .transition()
          .duration(180)
          .ease(d3.easeCubicOut)
          .call(zoomBehavior.transform, d3.zoomIdentity);
        return;
      }

      let targetFeatures = features;
      if (camKey !== 'all') {
        targetFeatures = features.filter((f) => f._island === camKey);
      }
      if (!targetFeatures.length) return;

      const fc = { type: 'FeatureCollection' as const, features: targetFeatures };
      const [[x0, y0], [x1, y1]] = pathGen.bounds(fc);
      const dx = x1 - x0;
      const dy = y1 - y0;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const padFactor = camKey === 'all' ? 0.88 : frame.isMobile ? 0.72 : 0.74;
      const availH = frame.isMobile ? Math.max(160, frame.bottom - frame.top) : height;
      const scale = Math.max(
        1,
        Math.min(12, padFactor / Math.max(dx / width, dy / availH)),
      );
      const tx = width / 2 - scale * cx;
      const ty = (frame.isMobile ? frame.centerY : (height + 42) / 2) - scale * cy;

      d3.select(svgEl)
        .transition()
        .duration(180)
        .ease(d3.easeCubicOut)
        .call(zoomBehavior.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
    };

    const focusProvince = (provinceId: string) => {
      const svgEl = svgRef.current;
      const zoomBehavior = zoomRef.current;
      const pathGen = pathGenRef.current;
      if (!svgEl || !zoomBehavior || !pathGen) return;

      const targetFeatures = features.filter((f) => f._provinceId === provinceId);
      if (!targetFeatures.length) return;

      pendingZoomRef.current = null;
      const { width, height } = sizeRef.current;
      const frame = getVisibleFrame(width, height);
      const availH = frame.isMobile ? Math.max(140, frame.bottom - frame.top) : height;
      const fc = { type: 'FeatureCollection' as const, features: targetFeatures };
      const [[x0, y0], [x1, y1]] = pathGen.bounds(fc);
      const dx = Math.max(24, x1 - x0);
      const dy = Math.max(24, y1 - y0);
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const scale = Math.max(
        2.2,
        Math.min(6.5, (frame.isMobile ? 0.38 : 0.34) / Math.max(dx / width, dy / availH)),
      );
      const tx = width / 2 - scale * cx;
      const ty = frame.centerY - scale * cy;

      d3.select(svgEl)
        .transition()
        .duration(200)
        .ease(d3.easeCubicOut)
        .call(zoomBehavior.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
    };

    const focusPoint = (lng: number, lat: number, targetScale = 10) => {
      const svgEl = svgRef.current;
      const zoomBehavior = zoomRef.current;
      const projection = projectionRef.current;
      if (!svgEl || !zoomBehavior || !projection) return;

      const pt = projection([lng, lat]);
      if (!pt) return;

      pendingZoomRef.current = null;
      const { width, height } = sizeRef.current;
      const frame = getVisibleFrame(width, height);
      const scale = Math.max(1, Math.min(40, targetScale));
      const tx = width / 2 - scale * pt[0];
      const ty = frame.pointCenterY - scale * pt[1];

      d3.select(svgEl)
        .transition()
        .duration(200)
        .ease(d3.easeCubicOut)
        .call(zoomBehavior.transform, d3.zoomIdentity.translate(tx, ty).scale(scale));
    };

    useImperativeHandle(ref, () => ({
      zoomToIsland,
      focusProvince,
      focusPoint,
      zoomBy: (factor: number) => {
        const svgEl = svgRef.current;
        const zoomBehavior = zoomRef.current;
        if (!svgEl || !zoomBehavior) return;
        const now = performance.now();
        const currentK = d3.zoomTransform(svgEl).k;
        const baseK =
          pendingZoomRef.current && now < pendingZoomRef.current.expiresAt
            ? pendingZoomRef.current.targetK
            : currentK;
        const nextK = Math.max(1, Math.min(40, baseK * factor));
        pendingZoomRef.current = { targetK: nextK, expiresAt: now + 150 };
        d3.select(svgEl)
          .transition()
          .duration(100)
          .ease(d3.easeCubicOut)
          .call(zoomBehavior.scaleTo, nextK);
      },
      flashWrong: (id: string) => {
        if (gMapRef.current) {
          const provSel = gMapRef.current.selectAll<SVGPathElement, MapFeature>(
            `path.province[data-province="${CSS.escape(id)}"]`,
          );
          provSel.classed('flash-wrong', true);
          setTimeout(() => provSel.classed('flash-wrong', false), 260);
        }
        if (gDotsRef.current) {
          const dotSel = gDotsRef.current.selectAll<SVGGElement, MapDotItem>(
            `g.capital-dot-group[data-province="${CSS.escape(id)}"]`,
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
        const isMobile = width < 768;
        const projection = d3
          .geoMercator()
          .fitExtent(
            isMobile
              ? [
                  [18, 215],
                  [width - 18, height - 48],
                ]
              : [
                  [36, 98],
                  [width - 36, height - 34],
                ],
            fc,
          );
        const pathGenerator = d3.geoPath().projection(projection);

        projectionRef.current = projection;
        pathGenRef.current = pathGenerator;

        const gRoot = svg.append('g').attr('class', 'zoom-layer');
        gRootRef.current = gRoot;

        // Subtle pixel-stepped graticule grid
        gRoot
          .append('path')
          .datum(d3.geoGraticule10())
          .attr('d', pathGenerator)
          .attr('fill', 'none')
          .attr('stroke', 'rgba(192, 203, 220, 0.08)')
          .attr('stroke-width', 1)
          .attr('vector-effect', 'non-scaling-stroke')
          .attr('stroke-dasharray', '4 4')
          .style('pointer-events', 'none');

        const gMap = gRoot.append('g').attr('class', 'provinces-layer');
        const gDots = gRoot
          .append('g')
          .attr('class', 'dots-layer')
          .style('--dot-scale', '1');
        const gMarkers = gRoot
          .append('g')
          .attr('class', 'markers-layer')
          .style('--dot-scale', '1');
        lastDotScaleRef.current = 1;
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
            if (!canHover()) return;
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
            if (!canHover()) return;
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
            setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
            latestRef.current.onLandClick(
              d._provinceId,
              d._rawName,
              event.clientX,
              event.clientY,
            );
          });

        const zoomBehavior = d3
          .zoom<SVGSVGElement, unknown>()
          .scaleExtent([1, 40])
          .clickDistance(10)
          .wheelDelta((event: WheelEvent) => {
            const modeScale =
              event.deltaMode === 1 ? 0.11 : event.deltaMode ? 1.5 : 0.0044;
            const ctrlBoost = event.ctrlKey ? 5 : 1;
            const raw = -event.deltaY * modeScale * ctrlBoost;
            return Math.max(-1.6, Math.min(1.6, raw));
          })
          .on('zoom', (event) => {
            const { x, y, k } = event.transform;
            if (event.sourceEvent) {
              pendingZoomRef.current = null;
            }
            gRoot.attr('transform', `translate(${x},${y}) scale(${k})`);
            const dotScale = Math.max(0.045, 1 / Math.pow(k, 0.84));
            if (Math.abs(dotScale - lastDotScaleRef.current) > 0.008) {
              lastDotScaleRef.current = dotScale;
              const dotScaleStr = dotScale.toFixed(3);
              gDots.style('--dot-scale', dotScaleStr);
              gMarkers.style('--dot-scale', dotScaleStr);
            }
          });

        zoomRef.current = zoomBehavior;
        svg.call(zoomBehavior).on('dblclick.zoom', null);
        setBuildVersion((v) => v + 1);
      };

      buildMap();

      const handleResize = () => {
        const container = containerRef.current;
        if (!container) return;
        const nextW = container.clientWidth || 1200;
        const nextH = container.clientHeight || 800;
        const isInputActive = document.activeElement?.tagName === 'INPUT';
        if (isInputActive && Math.abs(nextW - sizeRef.current.width) < 4) {
          return;
        }
        if (
          Math.abs(nextW - sizeRef.current.width) < 2 &&
          Math.abs(nextH - sizeRef.current.height) < 2
        ) {
          return;
        }
        buildMap();
      };
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
    }, [features]);

    // Render / swap dot items (82 capitals or 33 HUCs) without rebuilding polygons
    useEffect(() => {
      const gMap = gMapRef.current;
      const gDots = gDotsRef.current;
      const projection = projectionRef.current;
      if (!gMap || !gDots || !projection) return;

      gDots.selectAll('*').remove();

      const dotGroups = gDots
        .selectAll<SVGGElement, MapDotItem>('g.capital-dot-group')
        .data(dots, (d) => d.id)
        .enter()
        .append('g')
        .attr('class', 'capital-dot-group')
        .attr('data-province', (d) => d.id)
        .attr('transform', (d) => {
          const pt = projection([d.lng, d.lat]);
          return pt ? `translate(${pt[0]}, ${pt[1]})` : 'translate(-999,-999)';
        })
        .on('mouseenter', (event: MouseEvent, d) => {
          if (!canHover()) return;
          if (latestRef.current.hoverLinkProvince) {
            gMap
              .selectAll(`path.province[data-province="${CSS.escape(d.id)}"]`)
              .classed('is-hovered', true);
          }
          gDots
            .selectAll(`g.capital-dot-group[data-province="${CSS.escape(d.id)}"]`)
            .classed('is-hovered', true);

          const {
            mode: curMode,
            hoverLinkProvince: linkProv,
            provinceResults: curProvResults,
            dotResults: curDotResults,
          } = latestRef.current;
          if (curMode === 'study' || curDotResults.has(d.id)) {
            const showProvContext =
              curMode === 'study' || !linkProv || curProvResults.has(d.id);
            setTooltip({
              visible: true,
              title: d.title,
              line1: showProvContext ? d.line1 : d.line2 || '',
              line2: showProvContext ? d.line2 : undefined,
            });
            requestAnimationFrame(() => positionTooltip(event.clientX, event.clientY));
          }
        })
        .on('mousemove', (event: MouseEvent) => {
          if (!canHover()) return;
          positionTooltip(event.clientX, event.clientY);
        })
        .on('mouseleave', (_event, d) => {
          if (latestRef.current.hoverLinkProvince) {
            gMap
              .selectAll(`path.province[data-province="${CSS.escape(d.id)}"]`)
              .classed('is-hovered', false);
          }
          gDots
            .selectAll(`g.capital-dot-group[data-province="${CSS.escape(d.id)}"]`)
            .classed('is-hovered', false);
          setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        })
        .on('click', (event: MouseEvent, d) => {
          if (event.defaultPrevented) return;
          event.stopPropagation();
          setTooltip((prev) => (prev.visible ? { ...prev, visible: false } : prev));
          if (latestRef.current.clickTarget === 'province') {
            latestRef.current.onLandClick(
              d.id,
              d.id,
              event.clientX,
              event.clientY,
            );
          } else {
            latestRef.current.onDotClick(d.id, event.clientX, event.clientY);
          }
        });

      const dotScalers = dotGroups.append('g').attr('class', 'capital-dot-scaler');

      dotScalers
        .append('rect')
        .attr('x', -13)
        .attr('y', -13)
        .attr('width', 26)
        .attr('height', 26)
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
    }, [dots, buildVersion]);

    // Sync province/dot state classes, dot visibility, target highlight, and reveal reticle
    useEffect(() => {
      const gMap = gMapRef.current;
      const gDots = gDotsRef.current;
      const gMarkers = gMarkerRef.current;
      const projection = projectionRef.current;
      if (!gMap || !gDots || !gMarkers || !projection) return;

      const resolvedActiveDots = activeDotIds ?? activeProvinceIds;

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
        .classed('is-inactive', (d) => {
          if (d._provinceId) {
            return !activeProvinceIds.has(d._provinceId);
          }
          return Boolean(activeIsland !== 'all' && d._island && d._island !== activeIsland);
        });

      gDots.style('display', showDots ? 'inline' : 'none');

      gDots
        .selectAll<SVGGElement, MapDotItem>('g.capital-dot-group')
        .classed('status-try1', (d) => dotResults.get(d.id)?.status === 'try1')
        .classed('status-try2', (d) => dotResults.get(d.id)?.status === 'try2')
        .classed('status-try3', (d) => dotResults.get(d.id)?.status === 'try3')
        .classed('status-missed', (d) => dotResults.get(d.id)?.status === 'missed')
        .classed(
          'is-revealed',
          (d) =>
            revealedTarget?.kind === 'dot' &&
            revealedTarget.provinceId === d.id,
        )
        .classed(
          'is-target-prompt',
          (d) =>
            targetPromptHighlight?.kind === 'dot' &&
            targetPromptHighlight.provinceId === d.id,
        )
        .classed('is-inactive', (d) => !resolvedActiveDots.has(d.id));

      gMarkers.selectAll('*').remove();

      const reticleDotId =
        (revealedTarget?.kind === 'dot' ? revealedTarget.provinceId : null) ??
        (targetPromptHighlight?.kind === 'dot' ? targetPromptHighlight.provinceId : null);

      if (reticleDotId) {
        const dotItem = dots.find((d) => d.id === reticleDotId);
        const pt = dotItem ? projection([dotItem.lng, dotItem.lat]) : null;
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
      dots,
      buildVersion,
      mode,
      showDots,
      activeIsland,
      activeProvinceIds,
      activeDotIds,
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
