// Performance monitoring and FPS tracking
export class PerformanceMonitor {
    private frameCount: number = 0;
    private lastFpsUpdate: number = 0;
    private fpsUpdateInterval: number = 1000; // Update FPS every second
    private frameTimes: number[] = [];
    private maxFrameTimeHistory: number = 60; // Keep last 60 frames
    
    public currentFPS: number = 60;
    public averageFrameTime: number = 16.67; // ms
    public minFrameTime: number = 16.67;
    public maxFrameTime: number = 16.67;
    
    // Performance quality levels
    public qualityLevel: 'high' | 'medium' | 'low' = 'high';
    
    // Metrics
    public blocksRendered: number = 0;
    public entitiesRendered: number = 0;
    public particlesRendered: number = 0;
    
    update(currentTime: number): void {
        this.frameCount++;
        
        // Calculate frame time
        if (this.lastFpsUpdate === 0) {
            this.lastFpsUpdate = currentTime;
            return;
        }
        
        const frameTime = currentTime - this.lastFpsUpdate;
        this.frameTimes.push(frameTime);
        
        // Keep only last N frames
        if (this.frameTimes.length > this.maxFrameTimeHistory) {
            this.frameTimes.shift();
        }
        
        // Update FPS every second
        if (currentTime - this.lastFpsUpdate >= this.fpsUpdateInterval) {
            const avgFrameTime = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
            this.currentFPS = Math.round(1000 / avgFrameTime);
            this.averageFrameTime = avgFrameTime;
            
            if (this.frameTimes.length > 0) {
                this.minFrameTime = Math.min(...this.frameTimes);
                this.maxFrameTime = Math.max(...this.frameTimes);
            }
            
            // Adjust quality based on performance
            this.adjustQuality();
            
            this.lastFpsUpdate = currentTime;
            this.frameTimes = [];
        }
    }
    
    private adjustQuality(): void {
        if (this.currentFPS < 30) {
            this.qualityLevel = 'low';
        } else if (this.currentFPS < 50) {
            this.qualityLevel = 'medium';
        } else {
            this.qualityLevel = 'high';
        }
    }
    
    resetMetrics(): void {
        this.blocksRendered = 0;
        this.entitiesRendered = 0;
        this.particlesRendered = 0;
    }
    
    shouldUsePostProcessing(): boolean {
        return this.qualityLevel === 'high';
    }
    
    shouldUseDetailedRendering(): boolean {
        return this.qualityLevel !== 'low';
    }
    
    getQualityMultiplier(): number {
        switch (this.qualityLevel) {
            case 'high': return 1.0;
            case 'medium': return 0.8;
            case 'low': return 0.6;
        }
    }
}

// Singleton instance
let monitorInstance: PerformanceMonitor | null = null;

export const getPerformanceMonitor = (): PerformanceMonitor => {
    if (!monitorInstance) {
        monitorInstance = new PerformanceMonitor();
    }
    return monitorInstance;
};

