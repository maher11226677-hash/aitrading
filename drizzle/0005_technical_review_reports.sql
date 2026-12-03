CREATE TABLE `technical_review_reports` (
	`id` varchar(36) NOT NULL,
	`ownerUserId` int NOT NULL,
	`symbol` varchar(16) NOT NULL,
	`reviewerEmployeeId` varchar(32) NOT NULL,
	`source` varchar(32) NOT NULL,
	`sourceTime` bigint,
	`receivedAt` timestamp(3),
	`payload` json NOT NULL,
	`status` enum('pending_review','reviewed') NOT NULL DEFAULT 'pending_review',
	`reviewedByUserId` int,
	`reviewedAt` timestamp(3),
	`createdAt` timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `technical_review_reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `technical_review_owner_status_idx` ON `technical_review_reports` (`ownerUserId`,`status`,`createdAt`);--> statement-breakpoint
CREATE INDEX `technical_review_reviewer_idx` ON `technical_review_reports` (`reviewerEmployeeId`,`status`,`createdAt`);