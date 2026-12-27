import { useState, useEffect, useMemo } from 'react';
import { Briefcase, Search } from 'lucide-react';
import JobListItem from '@/components/JobListItem';
import JobDetails from '@/components/JobDetails';
import { JobWithProfile } from '@/lib/types';
import { Layout } from '@/components/Layout';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent } from '@/components/ui/card';
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious, PaginationEllipsis } from '@/components/ui/pagination';

const JobsPage = () => {
  const [jobs, setJobs] = useState<JobWithProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedJob, setSelectedJob] = useState<JobWithProfile | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [currentPage, setCurrentPage] = useState(1);
  const jobsPerPage = 8;

  useEffect(() => {
    const fetchJobs = async () => {
      try {
        const response = await fetch('/api/jobs');
        if (response.ok) {
          const data = await response.json();
          setJobs(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        console.error('Error fetching jobs:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchJobs();
  }, []);

  const filteredAndSortedJobs = useMemo(() => {
    return jobs
      .filter(job => {
        const titleMatch = job.title.toLowerCase().includes(searchQuery.toLowerCase());
        const locationMatch = !locationFilter || (job.location && job.location.toLowerCase().includes(locationFilter.toLowerCase()));
        return titleMatch && locationMatch;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'salary_high':
            return (b.salary_max || 0) - (a.salary_max || 0);
          case 'salary_low':
            return (a.salary_min || 0) - (b.salary_min || 0);
          case 'oldest':
            return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          case 'newest':
          default:
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }
      });
  }, [jobs, searchQuery, locationFilter, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, locationFilter, sortBy]);

  const totalPages = Math.ceil(filteredAndSortedJobs.length / jobsPerPage);
  const safePage = Math.min(currentPage, Math.max(1, totalPages));

  useEffect(() => {
    if (currentPage !== safePage) setCurrentPage(safePage);
  }, [currentPage, safePage]);

  const currentJobs = useMemo(() => {
    const startIndex = (safePage - 1) * jobsPerPage;
    return filteredAndSortedJobs.slice(startIndex, startIndex + jobsPerPage);
  }, [filteredAndSortedJobs, safePage]);

  const pageItems = useMemo(() => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);

    const pages = new Set<number>([1, totalPages, safePage]);
    if (safePage > 2) pages.add(safePage - 1);
    if (safePage < totalPages - 1) pages.add(safePage + 1);
    if (safePage <= 3) {
      pages.add(2);
      pages.add(3);
      pages.add(4);
    }
    if (safePage >= totalPages - 2) {
      pages.add(totalPages - 1);
      pages.add(totalPages - 2);
      pages.add(totalPages - 3);
    }

    const sortedPages = Array.from(pages).filter(page => page >= 1 && page <= totalPages).sort((a, b) => a - b);
    const items: Array<number | 'ellipsis'> = [];
    sortedPages.forEach((page, index) => {
      if (index > 0 && page - sortedPages[index - 1] > 1) items.push('ellipsis');
      items.push(page);
    });
    return items;
  }, [totalPages, safePage]);

  useEffect(() => {
    if (!selectedJob && currentJobs.length > 0) {
      setSelectedJob(currentJobs[0]);
    } else if (selectedJob && !currentJobs.find(job => job.id === selectedJob.id)) {
      setSelectedJob(currentJobs[0] || null);
    }
  }, [currentJobs, selectedJob]);

  const handleAppliedChange = (jobId: number, applied: boolean) => {
    setJobs(list => list.map(job => (job.id === jobId ? { ...job, has_applied: applied } : job)));
    setSelectedJob(job => (job?.id === jobId ? { ...job, has_applied: applied } : job));
  };

  const handleJobSelect = (job: JobWithProfile) => setSelectedJob(job);

  return (
    <Layout>
      <div className="container mx-auto max-w-full px-4 py-8">
        <div className="mb-8 flex items-center gap-4">
          <Briefcase className="h-8 w-8 text-primary" />
          <h1 className="text-3xl font-bold">Job Listings</h1>
        </div>

        <Card className="mb-8">
          <CardContent className="flex flex-col items-center gap-4 p-4 md:flex-row">
            <div className="relative w-full flex-grow">
              <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Filter by title..." className="pl-10" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} />
            </div>
            <div className="relative w-full flex-grow">
              <Input placeholder="Filter by location..." value={locationFilter} onChange={event => setLocationFilter(event.target.value)} />
            </div>
            <div className="w-full flex-grow md:w-auto md:min-w-[200px]">
              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger><SelectValue placeholder="Sort by" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest</SelectItem>
                  <SelectItem value="oldest">Oldest</SelectItem>
                  <SelectItem value="salary_high">Salary: High to Low</SelectItem>
                  <SelectItem value="salary_low">Salary: Low to High</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        <div className="grid min-w-0 grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col lg:col-span-5 xl:col-span-4">
            {loading ? (
              <div className="py-10 text-center">Loading jobs...</div>
            ) : (
              <section aria-label="Job results" className="flex min-w-0 flex-col">
                <div id="job-results-list" className="flex min-w-0 flex-col gap-4">
                  {currentJobs.length > 0 ? (
                    currentJobs.map(job => (
                      <JobListItem key={job.id} job={job} onSelect={handleJobSelect} isSelected={selectedJob?.id === job.id} />
                    ))
                  ) : (
                    <div className="py-10 text-center text-muted-foreground">No jobs match your criteria.</div>
                  )}
                </div>
              </section>
            )}

            {!loading && totalPages > 1 && (
              <footer aria-label="Job results pagination" className="mt-6 w-full min-w-0 shrink-0 border-t pt-4">
                {/* Compact, single-row controls on phones prevent the page numbers wrapping into the job-card flow. */}
                <Pagination className="w-full max-w-full sm:hidden">
                  <PaginationContent className="w-full max-w-full flex-nowrap justify-between gap-2">
                    <PaginationItem>
                      <PaginationPrevious
                        href="#"
                        onClick={event => {
                          event.preventDefault();
                          setCurrentPage(page => Math.max(1, page - 1));
                        }}
                        className={safePage === 1 ? 'pointer-events-none opacity-50' : ''}
                      />
                    </PaginationItem>
                    <PaginationItem>
                      <span className="whitespace-nowrap px-2 text-xs font-medium text-muted-foreground" aria-live="polite">
                        Page {safePage} of {totalPages}
                      </span>
                    </PaginationItem>
                    <PaginationItem>
                      <PaginationNext
                        href="#"
                        onClick={event => {
                          event.preventDefault();
                          setCurrentPage(page => Math.min(totalPages, page + 1));
                        }}
                        className={safePage === totalPages ? 'pointer-events-none opacity-50' : ''}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>

                {/* Full numbered pagination remains available from the small breakpoint upward. */}
                <Pagination className="hidden w-full max-w-full sm:flex">
                  <PaginationContent className="max-w-full flex-wrap justify-center gap-1">
                    <PaginationItem>
                      <PaginationPrevious
                        href="#"
                        onClick={event => {
                          event.preventDefault();
                          setCurrentPage(page => Math.max(1, page - 1));
                        }}
                        className={safePage === 1 ? 'pointer-events-none opacity-50' : ''}
                      />
                    </PaginationItem>
                    {pageItems.map((item, index) => (
                      <PaginationItem key={item === 'ellipsis' ? `ellipsis-${index}` : item}>
                        {item === 'ellipsis' ? (
                          <PaginationEllipsis />
                        ) : (
                          <PaginationLink
                            href="#"
                            onClick={event => {
                              event.preventDefault();
                              setCurrentPage(item);
                            }}
                            isActive={safePage === item}
                            aria-label={`Page ${item}`}
                          >
                            {item}
                          </PaginationLink>
                        )}
                      </PaginationItem>
                    ))}
                    <PaginationItem>
                      <PaginationNext
                        href="#"
                        onClick={event => {
                          event.preventDefault();
                          setCurrentPage(page => Math.min(totalPages, page + 1));
                        }}
                        className={safePage === totalPages ? 'pointer-events-none opacity-50' : ''}
                      />
                    </PaginationItem>
                  </PaginationContent>
                </Pagination>
                <p className="mt-2 hidden text-center text-xs text-muted-foreground sm:block">
                  Page {safePage} of {totalPages}
                </p>
              </footer>
            )}
          </div>

          <div className="min-w-0 lg:col-span-7 xl:col-span-8">
            <div className="sticky top-24">
              {selectedJob ? <JobDetails key={selectedJob.id} job={selectedJob} onAppliedChange={handleAppliedChange} /> : <div className="rounded-lg border p-10 text-center text-muted-foreground">Select a job to see the details.</div>}
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default JobsPage;
