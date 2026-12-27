"use client";

import { useState } from 'react';
import Link from 'next/link';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import { Card, CardContent } from '@/components/ui/card';
import { useToast } from '@/components/ui/use-toast';
import { APPLICATION_STATUSES } from '@/lib/jobs';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

const pipelineStatuses = APPLICATION_STATUSES;

export const CandidatePipeline = ({ applicants: initialApplicants }: { applicants: any[] }) => {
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
      toast({ variant: 'destructive', title: 'Status not saved', description: answer?.error || 'Please try again.' });
    }
  };

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {pipelineStatuses.map((status) => (
          <Droppable key={status} droppableId={status}>
            {(provided) => (
              <div
                ref={provided.innerRef}
                {...provided.droppableProps}
                className="bg-muted/50 rounded-lg p-4"
              >
                <h2 className="font-semibold mb-4 capitalize">{status}</h2>
                {applicants
                  .filter((app) => app.status === status)
                  .map((applicant, index) => (
                    <Draggable key={applicant.id} draggableId={applicant.id.toString()} index={index}>
                      {(provided) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          {...provided.dragHandleProps}
                          className="mb-4"
                        >
                          <Card>
                            <CardContent className="p-4 flex items-center gap-4">
                              <Avatar>
                                <AvatarImage src={applicant.candidate.avatar_url} />
                                <AvatarFallback>{applicant.candidate.full_name?.charAt(0)}</AvatarFallback>
                              </Avatar>
                              <div>
                                <Link href={`/${applicant.candidate.id}`} className="font-semibold hover:underline">{applicant.candidate.full_name}</Link>
                                <p className="text-sm text-muted-foreground">{applicant.candidate.headline}</p>
                                <label className="sr-only" htmlFor={`status-${applicant.id}`}>Status of {applicant.candidate.full_name}</label>
                                <select
                                  id={`status-${applicant.id}`}
                                  value={applicant.status}
                                  onChange={(event) => moveTo(applicant.id.toString(), event.target.value)}
                                  className="mt-2 h-8 rounded-md border bg-background px-2 text-sm capitalize"
                                >
                                  {pipelineStatuses.map((option) => <option key={option} value={option}>{option}</option>)}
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
