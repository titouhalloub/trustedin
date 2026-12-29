"use client";

import { useState } from 'react';
import Link from 'next/link';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { useT } from '@/components/platform/kit';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/components/ui/use-toast';
import { APPLICATION_STATUSES } from '@/lib/jobs';
import { UserAvatar } from '@/components/UserAvatar';

const pipelineStatuses = APPLICATION_STATUSES;

export const CandidatePipeline = ({ applicants: initialApplicants }: { applicants: any[] }) => {
  const { t, label } = useT();
  const [applicants, setApplicants] = useState(initialApplicants);
  const { toast } = useToast();

  const onDragEnd = async (result: any) => {
    const { destination, source, draggableId } = result;

    if (!destination) {
      return;
    }

    if (
      destination.droppableId === source.droppableId &&
      destination.index === source.index
    ) {
      return;
    }

    await moveTo(draggableId, destination.droppableId);
  };

  const moveTo = async (applicationId: string, status: string) => {
    const previous = applicants.find((app) => app.id.toString() === applicationId)?.status;
    if (!previous || previous === status) return;
    const setStatus = (value: string) =>
      setApplicants((list) => list.map((app) => (app.id.toString() === applicationId ? { ...app, status: value } : app)));
    setStatus(status);
    const response = await fetch('/api/recruiter/jobs/applicants/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ applicationId, status }),
    }).catch(() => null);
    if (!response?.ok) {
      setStatus(previous);
      const answer = await response?.json().catch(() => null);
      toast({ variant: 'destructive', title: t('Status not saved'), description: t(answer?.error || 'Please try again.') });
    }
  };

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="grid gap-3 pb-2 md:auto-cols-[minmax(13rem,1fr)] md:grid-flow-col md:overflow-x-auto">
        {pipelineStatuses.map((status) => (
          <Droppable key={status} droppableId={status}>
            {(provided) => (
              <div
                ref={provided.innerRef}
                {...provided.droppableProps}
                className="min-w-0 rounded-md bg-muted/50 p-3"
              >
                <h2 className="mb-3 flex justify-between text-sm font-medium"><span>{label(`stage_${status}`)}</span><span className="tabular-nums text-muted-foreground">{applicants.filter((app) => app.status === status).length}</span></h2>
                {applicants
                  .filter((app) => app.status === status)
                  .map((applicant, index) => (
                    <Draggable key={applicant.id} draggableId={applicant.id.toString()} index={index}>
                      {(provided) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          {...provided.dragHandleProps}
                          className="mb-2"
                        >
                          <Card>
                            <CardContent className="space-y-3 p-3">
                              <div className="flex items-center gap-2.5">
                                <UserAvatar name={applicant.candidate.full_name} src={applicant.candidate.avatar_url} className="h-8 w-8 shrink-0" />
                                <div className="min-w-0 text-sm">
                                  <Link href={`/${applicant.candidate.id}`} className="block truncate font-medium hover:underline">{applicant.candidate.full_name || applicant.candidate.username}</Link>
                                  <p className="truncate text-[13px] text-muted-foreground">{applicant.candidate.headline}</p>
                                </div>
                              </div>
                              <div>
                                <label className="sr-only" htmlFor={`status-${applicant.id}`}>{t('Status of {name}', { name: applicant.candidate.full_name })}</label>
                                <select
                                  id={`status-${applicant.id}`}
                                  value={applicant.status}
                                  onChange={(event) => moveTo(applicant.id.toString(), event.target.value)}
                                  className="h-8 w-full rounded-md border bg-background px-2 text-sm"
                                >
                                  {pipelineStatuses.map((option) => <option key={option} value={option}>{label(`stage_${option}`)}</option>)}
                                </select>
                              </div>
                            </CardContent>
                          </Card>
                        </div>
                      )}
                    </Draggable>
                  ))}
                {provided.placeholder}
              </div>
            )}
          </Droppable>
        ))}
      </div>
    </DragDropContext>
  );
};
