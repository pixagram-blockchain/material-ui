import * as React from 'react';
import { TabsTypeMap, TabsClassKey } from '@pixagram/material-ui-core/Tabs';
import { Omit } from '@pixagram/material-ui-core/foundation/types';
import { OverridableComponent, OverrideProps } from '@pixagram/material-ui-core/OverridableComponent';

export interface TabListTypeMap<
  P = {},
  D extends React.ElementType = TabsTypeMap['defaultComponent']
> {
  props: P & Omit<TabsTypeMap['props'], 'value'>;
  defaultComponent: D;
  classKey: TabListClassKey;
}
/**
 *
 * Demos:
 *
 * - [Tabs](https://mui.com/components/tabs/)
 *
 * API:
 *
 * - [TabList API](https://mui.com/api/tab-list/)
 * - inherits [Tabs API](https://mui.com/api/tabs/)
 */
declare const TabList: OverridableComponent<TabListTypeMap>;

export type TabListClassKey = TabsClassKey;

export type TabListProps<
  D extends React.ElementType = TabListTypeMap['defaultComponent'],
  P = {}
> = OverrideProps<TabListTypeMap<P, D>, D>;

export default TabList;
