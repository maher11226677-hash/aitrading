export type LearningLesson = {
  title: string;
  goal: string;
  practice: string;
  evidence: string;
};

export type LearningMaterial = {
  id: string;
  sourceUrl: string;
  videoId: string;
  title: string;
  transcript: string;
  transcriptSource: "captions" | "provided";
  summary: string;
  lessons: LearningLesson[];
  createdAt: Date;
};

export type LearningAssignmentStatus = "assigned" | "in_progress" | "completed" | "needs_review";

export type LearningAssignment = {
  id: string;
  materialId: string;
  lessonIndex: number;
  lessonTitle: string;
  goal: string;
  practice: string;
  evidence: string;
  employeeId: string;
  employeeName: string;
  status: LearningAssignmentStatus;
  ownerNote: string;
  createdAt: Date;
  updatedAt: Date;
};
