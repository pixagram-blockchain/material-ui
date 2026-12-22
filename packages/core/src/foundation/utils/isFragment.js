import * as React from 'react';

/** Children made of a fragment are one child to React, which the components that number their children cannot know. */
export default function isFragment(node) {
  return React.isValidElement(node) && node.type === React.Fragment;
}
