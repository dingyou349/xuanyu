import { queryOptions } from "@tanstack/react-query";
import { keepPreviousData, useXuanyuQuery } from "../hooks/useXuanyuQuery";
import { queryKeys } from "../platform/queryClient";
import {
  fetchCelestial,
  fetchEvent,
  fetchEvents,
  fetchEventsMeta,
  fetchFigures,
  type XuanShiEventsMetaResponse,
} from "./dataService";

export interface XuanShiEventsListParams {
  tradition?: string;
  dynasty?: string;
  history?: string;
  q?: string;
  page: number;
  pageSize: number;
}

export function xuanshiEventsMetaQueryOptions(tradition: string) {
  return queryOptions<XuanShiEventsMetaResponse>({
    queryKey: queryKeys.xuanshi.eventsMeta(tradition),
    queryFn: () => fetchEventsMeta(tradition),
    staleTime: Infinity,
    gcTime: 30 * 60_000,
  });
}

export function xuanshiEventsListQueryOptions(params: XuanShiEventsListParams) {
  return queryOptions({
    queryKey: queryKeys.xuanshi.eventsList(params),
    queryFn: () =>
      fetchEvents({
        tradition: params.tradition || undefined,
        dynasty: params.dynasty || undefined,
        history: params.history || undefined,
        q: params.q || undefined,
        page: params.page,
        page_size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
  });
}

export function xuanshiEventDetailQueryOptions(eventId: string) {
  return queryOptions({
    queryKey: queryKeys.xuanshi.eventDetail(eventId),
    queryFn: () => fetchEvent(eventId),
    staleTime: Infinity,
    gcTime: 30 * 60_000,
  });
}

export function xuanshiCelestialListQueryOptions(params: {
  dynasty?: string;
  omen?: string;
  history?: string;
  source?: string;
  yearFrom?: string;
  yearTo?: string;
  crosswalk?: string;
  inChapter?: string;
  q?: string;
  page: number;
  pageSize: number;
}) {
  return queryOptions({
    queryKey: queryKeys.xuanshi.celestialList(params),
    queryFn: () =>
      fetchCelestial({
        dynasty: params.dynasty || undefined,
        omen: params.omen || undefined,
        history: params.history || undefined,
        source: params.source || undefined,
        year_from: params.yearFrom || undefined,
        year_to: params.yearTo || undefined,
        crosswalk: params.crosswalk || undefined,
        in_chapter: params.inChapter || undefined,
        q: params.q || undefined,
        page: params.page,
        page_size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
  });
}

export function xuanshiFiguresListQueryOptions(params: {
  dynasty?: string;
  q?: string;
  page: number;
  pageSize: number;
}) {
  return queryOptions({
    queryKey: queryKeys.xuanshi.figuresList(params),
    queryFn: () =>
      fetchFigures({
        dynasty: params.dynasty || undefined,
        q: params.q || undefined,
        page: params.page,
        page_size: params.pageSize,
      }),
    placeholderData: keepPreviousData,
    staleTime: 10 * 60_000,
    gcTime: 30 * 60_000,
  });
}

export function useXuanShiEventsMetaQuery(tradition: string) {
  return useXuanyuQuery(xuanshiEventsMetaQueryOptions(tradition));
}

export function useXuanShiEventsListQuery(params: XuanShiEventsListParams) {
  return useXuanyuQuery(xuanshiEventsListQueryOptions(params));
}
