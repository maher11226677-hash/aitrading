CREATE TABLE `learning_assignments` (
	`id` varchar(36) NOT NULL,
	`ownerUserId` int NOT NULL,
	`materialId` varchar(36) NOT NULL,
	`lessonIndex` int NOT NULL,
	`lessonTitle` varchar(180) NOT NULL,
	`goal` text NOT NULL,
	`practice` text NOT NULL,
	`evidence` text NOT NULL,
	`employeeId` varchar(32) NOT NULL,
	`status` enum('assigned','in_progress','completed','needs_review') NOT NULL DEFAULT 'assigned',
	`ownerNote` text NOT NULL,
	`createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
		`updatedAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `learning_assignments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `learning_materials` (
	`id` varchar(36) NOT NULL,
	`ownerUserId` int NOT NULL,
	`sourceUrl` varchar(512) NOT NULL,
	`videoId` varchar(16) NOT NULL,
	`title` varchar(512) NOT NULL,
	`transcript` text NOT NULL,
	`transcriptSource` enum('captions','provided') NOT NULL,
	`summary` text NOT NULL,
	`lessons` json NOT NULL,
	`createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `learning_materials_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `learning_assignments_owner_status_idx` ON `learning_assignments` (`ownerUserId`,`status`,`updatedAt`);--> statement-breakpoint
CREATE INDEX `learning_assignments_employee_idx` ON `learning_assignments` (`ownerUserId`,`employeeId`,`updatedAt`);--> statement-breakpoint
CREATE INDEX `learning_assignments_lesson_idx` ON `learning_assignments` (`ownerUserId`,`materialId`,`lessonIndex`);--> statement-breakpoint
CREATE INDEX `learning_materials_owner_idx` ON `learning_materials` (`ownerUserId`,`createdAt`);
