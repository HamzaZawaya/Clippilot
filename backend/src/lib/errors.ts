export class HttpError extends Error {
  constructor(
    public statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export class PipelineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PipelineError';
  }
}

export class JobCancelled extends Error {
  constructor() {
    super('Job was deleted');
    this.name = 'JobCancelled';
  }
}

export class WorkerShutdown extends Error {
  constructor() {
    super('Worker shutting down');
    this.name = 'WorkerShutdown';
  }
}
