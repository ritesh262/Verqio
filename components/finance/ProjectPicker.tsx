'use client';

import React from 'react';
import { ProjectSelect, ProjectSelectOption, ProjectSelectProps } from '@/components/ui/ProjectSelect';

export type ProjectOption = ProjectSelectOption;

export interface ProjectPickerProps extends Omit<ProjectSelectProps, 'projects'> {
  projects?: ProjectSelectOption[];
}

export function ProjectPicker(props: ProjectPickerProps) {
  return (
    <ProjectSelect
      {...props}
      triggerClassName={`fin-picker-trigger ${props.triggerClassName || ''}`.trim()}
    />
  );
}
