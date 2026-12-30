import { Rows } from '@/components/motion';
import React, { useState, useEffect } from "react";
import { useRouter } from "next/router";
import Link from "next/link";

// UI Components
import {
  Card,
  CardHeader,
  CardContent,
  CardFooter,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/use-toast";
import { Label } from "@/components/ui/label";
import { Loader2, Github, Plus, Trash2, Edit, X } from 'lucide-react';
import { useUser, useSupabaseClient } from "@supabase/auth-helpers-react";
import { ExperienceFormModal } from "./ExperienceFormModal";
import { EducationFormModal } from "./EducationFormModal";
import { Profile, Experience, Education, Skill } from "@/lib/types";
import { useVisitorT } from '@/components/platform/visitor';

interface EditProfileFormProps {
  profile: Profile;
}

export function EditProfileForm({ profile }: EditProfileFormProps) {
  const { t, date } = useVisitorT();
  const supabase = useSupabaseClient();
  const user = useUser();
  const router = useRouter();
  const { toast } = useToast();

  // Form state
  const [fullName, setFullName] = useState(profile.full_name || "");
  const [headline, setHeadline] = useState(profile.headline || "");
  const [bio, setBio] = useState(profile.bio || "");
  const [location, setLocation] = useState(profile.location || "");
  const [yearsExperience, setYearsExperience] = useState<string>(profile.years_experience != null ? String(profile.years_experience) : "");
  const [experiences, setExperiences] = useState<Experience[]>(profile.experiences || []);
  const [education, setEducation] = useState<Education[]>(profile.education || []);
  const [skills, setSkills] = useState<Skill[]>(profile.skills || []);
  const [interests, setInterests] = useState<string[]>(profile.interests || []);
  const [newSkill, setNewSkill] = useState('');
  const [newInterest, setNewInterest] = useState('');

  // Modal states
  const [isExperienceModalOpen, setIsExperienceModalOpen] = useState(false);
  const [editingExperience, setEditingExperience] = useState<Experience | null>(null);
  const [isEducationModalOpen, setIsEducationModalOpen] = useState(false);
  const [editingEducation, setEditingEducation] = useState<Education | null>(null);
  const [loading, setLoading] = useState(false);

  // GitHub connection state
  const [isGitHubConnected, setIsGitHubConnected] = useState(
    !!profile.github_username
  );

  // Update GitHub status if URL has gh_connected query
  useEffect(() => {
    if (router.query.gh_connected === "1") {
      setIsGitHubConnected(true);
      toast({
        title: t('GitHub Connected!'),
        description: t('You can now fetch GitHub data for scoring.'),
      });
      router.replace(router.pathname, undefined, { shallow: true });
    }
  }, [router, toast]);

  // Save profile changes
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const { error } = await supabase
      .from("profiles")
      .update({ 
        full_name: fullName, 
        headline: headline,
        bio: bio,
        location: location,
        years_experience: yearsExperience === "" ? null : Math.max(0, Math.min(60, parseInt(yearsExperience, 10) || 0)),
        interests: interests, // Save the interests array directly
      })
      .eq("id", user?.id);

    if (error) {
      toast({ title: t('Error'), description: t(error.message) });
    } else {
      toast({ title: t('Profile updated!') });
    }

    setLoading(false);
  };

  const handleSaveExperience = async (experienceData: Omit<Experience, 'id'>) => {
    if (!user || !supabase) return;

    if (editingExperience) {
      // Update existing experience
      const { data, error } = await supabase
        .from('experiences')
        .update(experienceData)
        .eq('id', editingExperience.id)
        .select()
        .single();
      if (error) {
        toast({ title: t('Error updating experience'), description: t(error.message), variant: "destructive" });
      } else {
        toast({ title: t('Experience updated!') });
        setExperiences(experiences.map(exp => exp.id === editingExperience.id ? data : exp));
      }
    } else {
      // Add new experience
      const { data, error } = await supabase
        .from('experiences')
        .insert([{ ...experienceData, user_id: user.id }])
        .select()
        .single();
      if (error) {
        toast({ title: t('Error saving experience'), description: t(error.message), variant: "destructive" });
      } else {
        toast({ title: t('Experience added!') });
        setExperiences([...experiences, data]);
      }
    }
    setIsExperienceModalOpen(false);
    setEditingExperience(null);
  };

  const handleDeleteExperience = async (experienceId: string) => {
    if (!supabase || !window.confirm(t('Are you sure you want to delete this experience?'))) return;
    const { error } = await supabase.from('experiences').delete().eq('id', experienceId);
    if (error) {
      toast({ title: t('Error deleting experience'), description: t(error.message), variant: "destructive" });
    } else {
      toast({ title: t('Experience deleted.') });
      setExperiences(experiences.filter(exp => exp.id !== experienceId));
    }
  };

  const handleSaveEducation = async (educationData: Omit<Education, 'id'>) => {
    if (!user || !supabase) return;

    if (editingEducation) {
      // Update existing education
      const { data, error } = await supabase
        .from('education')
        .update(educationData)
        .eq('id', editingEducation.id)
        .select()
        .single();
      if (error) {
        toast({ title: t('Error updating education'), description: t(error.message), variant: "destructive" });
      } else {
        toast({ title: t('Education updated!') });
        setEducation(education.map(edu => edu.id === editingEducation.id ? data : edu));
      }
    } else {
      // Add new education
      const { data, error } = await supabase
        .from('education')
        .insert([{ ...educationData, user_id: user.id }])
        .select()
        .single();
      if (error) {
        toast({ title: t('Error saving education'), description: t(error.message), variant: "destructive" });
      } else {
        toast({ title: t('Education added!') });
        setEducation([...education, data]);
      }
    }
    setIsEducationModalOpen(false);
    setEditingEducation(null);
  };

  const handleDeleteEducation = async (educationId: string) => {
    if (!supabase || !window.confirm(t('Are you sure you want to delete this education entry?'))) return;
    const { error } = await supabase.from('education').delete().eq('id', educationId);
    if (error) {
      toast({ title: t('Error deleting education'), description: t(error.message), variant: "destructive" });
    } else {
      toast({ title: t('Education deleted.') });
      setEducation(education.filter(edu => edu.id !== educationId));
    }
  };

  const handleAddSkill = async () => {
    if (!newSkill.trim() || !user || !supabase) return;
    const { data, error } = await supabase
      .from('skills')
      .insert({ name: newSkill.trim(), user_id: user.id })
      .select()
      .single();
    if (error) {
      toast({ title: t('Error adding skill'), description: t('This skill might already exist.'), variant: "destructive" });
    } else {
      setSkills([...skills, data]);
      setNewSkill("");
    }
  };

  const handleDeleteSkill = async (skillId: string) => {
    if (!supabase) return;
    const { error } = await supabase.from('skills').delete().eq('id', skillId);
    if (error) {
      toast({ title: t('Error deleting skill'), description: t(error.message), variant: "destructive" });
    } else {
      setSkills(skills.filter(s => s.id !== skillId));
    }
  };

  const handleAddInterest = () => {
    const trimmedInterest = newInterest.trim();
    if (!trimmedInterest) return;
    if (interests.includes(trimmedInterest)) {
      toast({ title: t('Interest already exists.'), variant: "destructive" });
      return;
    }
    setInterests([...interests, trimmedInterest]);
    setNewInterest("");
  };

  const handleDeleteInterest = (interestToDelete: string) => {
    setInterests(interests.filter((interest) => interest !== interestToDelete));
  };




  return (
    <div className="space-y-6">
      {/* GitHub Connection Section */}
      <Card>
      <CardHeader><CardTitle>{t('Connected accounts')}</CardTitle><CardDescription>{t('Your public GitHub activity counts towards the open source part of your Trust Score.')}</CardDescription></CardHeader>
      <CardContent>
        <div>
          <div className="flex items-center justify-between rounded-md border p-3">
            <div className="flex items-center gap-2">
              <Github className="h-5 w-5" />
              <span className="font-medium">{t('GitHub')}</span>
            </div>
            {isGitHubConnected ? (
              <form action="/api/github/disconnect" method="POST">
                <Button type="submit" variant="outline" size="sm">{t('Disconnect')}</Button>
              </form>
            ) : (
              <Button asChild variant="outline" size="sm"><a href="/api/github/start">{t('Connect GitHub')}</a></Button>
            )}
          </div>
        </div>
      </CardContent>
      </Card>
      <Card>
      <CardHeader>
        <CardTitle>{t('About you')}</CardTitle>
        <CardDescription>{t('This is what other people see.')}</CardDescription>
      </CardHeader>

      <form onSubmit={handleSave}>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="fullName">{t('Full name')}</Label>
            <Input
              id="fullName"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="headline">{t('Headline')}</Label>
            <Input
              id="headline"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder={t('e.g., Senior Software Engineer at Acme Inc.')}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="years_experience">{t('Years of experience')}</Label>
            <Input
              id="years_experience"
              type="number"
              min={0}
              max={60}
              value={yearsExperience}
              onChange={(e) => setYearsExperience(e.target.value)}
              placeholder="e.g., 5"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="location">{t('Location')}</Label>
            <Input
              id="location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t('e.g., San Francisco, CA')}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="bio">{t('Introduction')}</Label>
            <Textarea
              id="bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </div>
        </CardContent>

        <CardFooter className="flex justify-end">
          <Button type="submit" disabled={loading}>
            {loading && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
            {t('Save')}
          </Button>
        </CardFooter>
      </form>
      </Card>

      {/* Experience Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="space-y-1.5">
            <CardTitle>{t('Experience')}</CardTitle>
            <CardDescription>{t('Manage your work experience.')}</CardDescription>
          </div>
          <Button variant="outline" size="sm" type="button" onClick={() => { setEditingExperience(null); setIsExperienceModalOpen(true); }}>
            <Plus className="me-2 h-4 w-4" /> {t('Add experience')}
          </Button>
        </CardHeader>
        <CardContent>
          <Rows className="divide-y">
            {[...experiences].sort((a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime()).map((exp) => (
              <li key={exp.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium">{exp.title}</p>
                  <p className="text-sm">{exp.company}</p>
                  <p className="text-xs text-muted-foreground">
                    {date(exp.start_date)} - {exp.is_current ? t('Present') : (exp.end_date ? date(exp.end_date) : '–')}
                  </p>
                </div>
                <div className="flex items-center">
                  <Button variant="ghost" size="icon" onClick={() => { setEditingExperience(exp); setIsExperienceModalOpen(true); }} aria-label={t('Edit {title}', { title: exp.title })}><Edit className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDeleteExperience(exp.id)} aria-label={t('Delete {title}', { title: exp.title })}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </li>
            ))}
          </Rows>
          {experiences.length === 0 && 
            <p className="text-sm text-muted-foreground ">{t('Your work experiences will be listed here.')}</p>}
        </CardContent>
      </Card>

      {/* Education Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="space-y-1.5">
            <CardTitle>{t('Education')}</CardTitle>
            <CardDescription>{t('Manage your education history.')}</CardDescription>
          </div>
          <Button variant="outline" size="sm" type="button" onClick={() => { setEditingEducation(null); setIsEducationModalOpen(true); }}>
            <Plus className="me-2 h-4 w-4" /> {t('Add education')}
          </Button>
        </CardHeader>
        <CardContent>
          <Rows className="divide-y">
            {[...education].sort((a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime()).map((edu) => (
              <li key={edu.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="text-sm font-medium">{edu.school}</p>
                  <p className="text-sm">{edu.degree}{edu.field_of_study ? `, ${edu.field_of_study}` : ''}</p>
                  <p className="text-xs text-muted-foreground">{date(edu.start_date)} - {edu.end_date ? date(edu.end_date) : t('Present')}</p>
                </div>
                <div className="flex items-center">
                  <Button variant="ghost" size="icon" onClick={() => { setEditingEducation(edu); setIsEducationModalOpen(true); }} aria-label={t('Edit {school}', { school: edu.school })}><Edit className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDeleteEducation(edu.id)} aria-label={t('Delete {school}', { school: edu.school })}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </li>
            ))}
          </Rows>
          {education.length === 0 && (
            <p className="text-sm text-muted-foreground ">{t('Your education history will be listed here.')}</p>
          )}
        </CardContent>
      </Card>

      {/* Skills Section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="space-y-1.5">
            <CardTitle>{t('Skills')}</CardTitle>
            <CardDescription>{t('Shown on your profile and used in candidate search.')}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 mb-4">
            <Input placeholder={t('Add a skill')} aria-label={t('Add a skill')} value={newSkill} onChange={(e) => setNewSkill(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleAddSkill()} />
            <Button type="button" onClick={handleAddSkill}>{t('Add')}</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {skills.map(skill => (
              <div key={skill.id} className="flex items-center gap-1.5 rounded-full bg-muted py-1 pe-1.5 ps-3 text-[13px]">
                {skill.name}
                <button type="button" onClick={() => handleDeleteSkill(skill.id)} aria-label={t('Remove {name}', { name: skill.name })} className="rounded-full p-0.5 text-muted-foreground hover:text-foreground">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {skills.length === 0 && 
              <p className="text-sm text-muted-foreground ">{t('Add your skills to be listed here.')}</p>}
          </div>
        </CardContent>
      </Card>

      {/* Interests Section */}
      <Card>
        <CardHeader>
          <CardTitle>{t('Interests')}</CardTitle>
          <CardDescription>{t('Saved together with the About you section.')}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2 mb-4">
            <Input
              placeholder={t('Add an interest')} aria-label={t('Add an interest')}
              value={newInterest}
              onChange={(e) => setNewInterest(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddInterest())}
            />
            <Button type="button" onClick={handleAddInterest}>{t('Add')}</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {interests.map((interest, index) => (
              <div key={index} className="flex items-center gap-1.5 rounded-full bg-muted py-1 pe-1.5 ps-3 text-[13px]">
                {interest}
                <button type="button" onClick={() => handleDeleteInterest(interest)} aria-label={t('Remove {interest}', { interest })} className="rounded-full p-0.5 text-muted-foreground hover:text-foreground">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
            {interests.length === 0 && (
              <p className="text-sm text-muted-foreground ">{t('Add your interests to be listed here.')}</p>
            )}
          </div>
        </CardContent>
      </Card>

      <ExperienceFormModal
        isOpen={isExperienceModalOpen}
        onClose={() => { setIsExperienceModalOpen(false); setEditingExperience(null); }}
        onSave={handleSaveExperience}
        experience={editingExperience}
      />

      <EducationFormModal
        isOpen={isEducationModalOpen}
        onClose={() => { setIsEducationModalOpen(false); setEditingEducation(null); }}
        onSave={handleSaveEducation}
        education={editingEducation}
      />
    </div>
  );
}
